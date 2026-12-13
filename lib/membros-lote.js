// O que o assistente de IA da Academy faz no banco: criar, editar, clonar, organizar e excluir em lote, com um diário para desfazer cada pedido.
// Cada pedido trabalha numa Academy só (a do professor, ou a que o master abriu) e não alcança os itens das outras. Toda gravação passa por lib/membros.js, com as mesmas regras dos modais.
import { db, tx } from './db.js';
import { AuthError } from './auth.js';
import { areaPedida, areasDe, projetosDe } from './membros-areas.js';
import { TAB, anexosDe, arrange, arvore, cloneItem, createItem, deleteItem, areaDoItem, getItem, slugLivre, um, updateItem } from './membros.js';
import { caracteristicasDe, cursosDe, getProduto, listProdutos, regras, setCaracteristicas, setCursos } from './membros-produtos.js';
import { CAMPOS_PRODUTO, IMAGENS, NIVEIS, NO_BANCO, TIPOS_CURSO, achar, areaDaRota, camposDoNivel, hoje, lerVideo, partesDe, precoDe, produtoNoForm, reais, relogio, segundosDe } from './membros-core.js';

const bad = msg => new AuthError(400, msg);
const ORDEM = Object.keys(NIVEIS), MAX_LOTE = 200, MAX_LER = 30, MAX_LINHAS = 700;

/* ---------- campos ---------- */
const FORA = new Set(['nivel', 'id', 'filhos', 'modo_conteudo']);
const mesmoVideo = (a, b) => { const x = lerVideo(a), y = lerVideo(b); return !!x && !!y && x.provedor === y.provedor && x.id === y.id; };

// → { dados, avisos }. antes: o item que já existe. medidas: duração de cada link, lida do player no navegador
function camposDe(nivel, o, medidas, antes) {
  const aceita = camposDoNivel(nivel), dados = {}, avisos = [];
  for (const [k, v] of Object.entries(o)) {
    if (FORA.has(k) || v === undefined || v === null) continue;
    if (!aceita.includes(k)) throw bad(`${NIVEIS[nivel].nome} não tem o campo "${k}". Campos: ${aceita.join(', ')}`);
    dados[NO_BANCO[k] || k] = v;
  }
  if ('ativo' in dados) dados.ativo = dados.ativo === true || dados.ativo === 1;
  if ('duracao' in dados) {
    const s = typeof dados.duracao === 'number' ? Math.round(dados.duracao) : segundosDe(dados.duracao);
    if (!s) throw bad('duracao: use minutos e segundos, como "12:30"');
    dados.duracao = s;
  }
  // sem a duração não há como contar os 80%: o resto é gravado e a IA avisa
  if (dados.video_url && !dados.duracao && !(antes?.duracao && mesmoVideo(dados.video_url, antes.video_url)) && lerVideo(dados.video_url)?.provedor === 'youtube') {
    const s = Math.round(Number(medidas?.[dados.video_url])) || 0;
    if (s > 0) dados.duracao = s; else { avisos.push(`o vídeo ${dados.video_url} NÃO foi gravado: não consegui ler a duração (privado, removido ou bloqueado fora do YouTube?). Peça a duração ao usuário e grave com "duracao"`); delete dados.video_url; }
  }
  if (antes && typeof dados.conteudo === 'string' && antes.conteudo) {
    if (o.modo_conteudo === 'acrescentar') dados.conteudo = antes.conteudo + dados.conteudo;
    else if (o.modo_conteudo === 'inicio') dados.conteudo += antes.conteudo;
    else if (o.modo_conteudo !== 'substituir') throw bad('o item já tem conteúdo: informe "modo_conteudo" (substituir, acrescentar ou inicio)');
  }
  return { dados, avisos };
}

/* ---------- estrutura em texto ---------- */
const aspas = t => `"${t}"`, sem = (x, pares) => pares.filter(([k]) => !x[k]).map(([, n]) => n);
// [linha, nível de recuo] de cada item da Academy. so: { nivel, item } = só ele e o que há dentro
function linhas(area, so) {
  const por = Object.fromEntries(ORDEM.map(n => [n, Map.groupBy(db.prepare(`SELECT * FROM ${TAB[n]} ORDER BY ordem, id`).all(), x => x.pai_id ?? 0)]));
  const arq = new Map(); for (const a of db.prepare("SELECT alvo, alvo_id, papel, COUNT(*) AS n FROM membros_arquivos WHERE alvo != 'comentario' GROUP BY alvo, alvo_id, papel").all()) arq.set(`${a.alvo}/${a.alvo_id}/${a.papel}`, a.n);
  const out = [];
  const andar = (n, x, d) => {
    const tem = p => arq.get(`${n}/${x.id}/${p}`) || 0, info = [];
    if (n === 'curso') info.push(TIPOS_CURSO[x.tipo].toLowerCase());
    if (n === 'curso' || n === 'categoria') info.push(`capas ${x.formato}`);
    if ('ativo' in x && !x.ativo) info.push('INATIVO');
    if (n === 'aula') info.push(x.video_id ? `vídeo ${relogio(x.duracao)}` : 'sem vídeo', ...(tem('anexo') ? [`${tem('anexo')} anexo(s)`] : []));
    const falta = [...sem(x, [['resumo', 'resumo'], ['descricao', 'descrição']]), ...(n === 'modulo' || n === 'aula' ? sem(x, [['conteudo', 'conteúdo']]) : []), ...(n === 'modulo' || n === 'aula' || n === 'curso' ? sem(x, [['hashtags', 'hashtags']]) : []), ...(['curso', 'categoria', 'modulo'].includes(n) && !tem('capa') ? ['capa'] : []), ...(n === 'modulo' && !tem('headline') ? ['headline'] : [])];
    out.push({ n, id: x.id, d, t: `${'  '.repeat(d)}[${n} ${x.id}] ${aspas(x.titulo)}${info.length ? ` · ${info.join(' · ')}` : ''}${falta.length ? ` · vazio: ${falta.join(', ')}` : ''}` });
    const f = NIVEIS[n].filho; if (f) for (const y of por[f].get(x.id) || []) andar(f, y, d + 1);
  };
  if (so) andar(so.nivel, so.item, 0); else for (const p of por.projeto.get(0) || []) if (p.area_id === area) andar('projeto', p, 0);
  return out;
}
const existe = (area, nivel, id) => {
  if (!Object.hasOwn(NIVEIS, nivel)) throw bad(`nível "${nivel}" inválido: use ${ORDEM.join(', ')}`);
  const x = um(nivel, id); if (!x || areaDoItem(nivel, x.id) !== area) throw bad(`não existe ${NIVEIS[nivel].nome} com id ${id}`);
  return x;
};
const linhaProduto = p => {
  const v = precoDe(p), falta = sem({ ...p, hashtags: p.hashtags.length }, [['resumo', 'resumo'], ['descricao', 'descrição'], ['hashtags', 'hashtags'], ['checkout', 'checkout'], ['landing', 'landing'], ['preco', 'preço'], ...Object.keys(IMAGENS).map(k => [k, `imagem ${k}`])]);
  return `[produto ${p.id}] ${aspas(p.titulo)} · ${reais(v.final)}${v.vale ? ` (de ${reais(v.cheio)}${p.oferta_fim ? `, até ${p.oferta_fim}` : ''})` : v.venceu ? ' (oferta já terminou)' : ''} · ${p.acesso_dias ? `${p.acesso_dias} dias de acesso` : 'vitalício'} · cursos: ${p.cursos.join(', ') || 'nenhum'}${p.ativo ? '' : ' · INATIVO'}${falta.length ? ` · vazio: ${falta.join(', ')}` : ''}`;
};
const linhasProduto = area => listProdutos(area).slice(0, 200).map(linhaProduto).join('\n') || '(nenhum)';
// em que Academy a tela está
function areaDaTela(user, rota) { const areas = areasDe(user); return areaPedida(user, areaDaRota(partesDe(String(rota)), areas, projetosDe(areas), true)?.id); }
export function estado(user, rota, area = areaDaTela(user, rota)) {
  const onde = achar(arvore(user, area), partesDe(String(rota))), aqui = ORDEM.filter(n => onde[n]).map(n => `${n} ${onde[n].id} ${aspas(onde[n].titulo)}`);
  let l = linhas(area), nota = '';
  if (l.length > MAX_LINHAS) {   // grande demais: aulas só do curso aberto; as outras, pela ferramenta ver_estrutura
    let dono = null; l = l.filter(x => { if (x.n === 'curso') dono = x.id; return x.n !== 'aula' || dono === onde.curso?.id; });
    nota = '\n(As aulas dos outros cursos não aparecem: use ver_estrutura.)';
    if (l.length > MAX_LINHAS) { l = l.filter(x => ORDEM.indexOf(x.n) < 3); nota = '\n(Só até as categorias: use ver_estrutura para ver os módulos e as aulas.)'; }
  }
  return `O usuário está em: ${aqui.length ? aqui.join(' › ') : 'início (todos os projetos)'}\nEstrutura ([nível id] "título"; o recuo mostra o que fica dentro de quê):\n${l.map(x => x.t).join('\n') || '(nenhum projeto ainda)'}${nota}\nHoje é ${hoje()} (Brasília). Produtos à venda e inativos:\n${linhasProduto(area)}`;
}

/* ---------- diário para desfazer (em memória, por pedido) ---------- */
// { op: 'novo', nivel, id } · { op: 'muda', nivel, id, antes, depois } (só as colunas que mudaram)
const diarios = () => (globalThis.__mmMbDiario ??= new Map());
function anotar(chave, itens) {
  if (!chave || !itens.length) return;
  const j = diarios(); j.set(chave, [...(j.get(chave) || []), ...itens]);
  while (j.size > 20) j.delete(j.keys().next().value);
}
const chaveDe = (user, run) => (/^[\w-]{8,64}$/.test(String(run || '')) ? `${user.id}:${run}` : null);
// no produto, os cursos e as características entram na foto como se fossem colunas
const comCursos = (nivel, x) => (nivel === 'produto' && x ? { ...x, cursos: cursosDe(x.id).join(','), caracteristicas: JSON.stringify(caracteristicasDe(x.id)) } : x);
const foto = nivel => new Map(db.prepare(`SELECT * FROM ${TAB[nivel]}`).all().map(x => [x.id, comCursos(nivel, x)]));
// compara as tabelas de antes e depois de fn: nada do que mudou escapa do diário, inclusive a ordem dos irmãos
function comDiario(chave, niveis, fn) {
  const fotos = niveis.map(n => [n, foto(n)]), r = tx(fn), itens = [];
  for (const [nivel, era] of fotos) for (const x of foto(nivel).values()) {
    const a = era.get(x.id); if (!a) { itens.push({ op: 'novo', nivel, id: x.id }); continue; }
    const k = Object.keys(x).filter(c => c !== 'updated_at' && x[c] !== a[c]);
    if (k.length) itens.push({ op: 'muda', nivel, id: x.id, antes: Object.fromEntries(k.map(c => [c, a[c]])), depois: Object.fromEntries(k.map(c => [c, x[c]])) });
  }
  anotar(chave, itens);
  return r;
}
export function desfazer(user, run) {
  const chave = chaveDe(user, run), lista = diarios().get(chave);
  if (!lista) throw new AuthError(404, 'Não há mais o que desfazer neste pedido.');
  let n = 0; const ficou = [], apagar = [];
  tx(() => {
    for (const e of [...lista].reverse()) {
      const x = comCursos(e.nivel, um(e.nivel, e.id)); if (!x) continue;
      if (e.op === 'novo') { apagar.push([e.nivel, x]); continue; }
      const volta = Object.entries(e.antes).filter(([c]) => x[c] === e.depois[c]);   // mudado depois pelo usuário: fica como ele deixou
      if (volta.length < Object.keys(e.antes).length) ficou.push(x.titulo);
      const { cursos, caracteristicas, ...v } = Object.fromEntries(volta); if (!volta.length) continue;
      if (caracteristicas !== undefined) setCaracteristicas(x.id, JSON.parse(caracteristicas));
      if (cursos !== undefined) setCursos(x.id, cursos.split(',').filter(c => c && um('curso', c)).map(Number));
      if (v.pai_id && !um(NIVEIS[e.nivel].pai, v.pai_id)) { ficou.push(x.titulo); continue; }
      if ('pai_id' in v || 'slug' in v) v.slug = slugLivre(e.nivel, v.pai_id ?? x.pai_id, v.slug ?? x.slug, x.id);
      const k = Object.keys(v); if (k.length) db.prepare(`UPDATE ${TAB[e.nivel]} SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => v[c]), x.id); n++;
    }
  });
  // de dentro para fora. Se alguém pôs algo novo dentro do que a IA criou, esse item fica
  apagar.sort((a, b) => ORDEM.indexOf(b[0]) - ORDEM.indexOf(a[0]));
  for (const [nivel, x] of apagar) {
    const f = NIVEIS[nivel]?.filho;
    if (f && db.prepare(`SELECT 1 FROM ${TAB[f]} WHERE pai_id = ?`).get(x.id)) { ficou.push(x.titulo); continue; }
    regras(nivel).excluir(x.id); n++;
  }
  diarios().delete(chave);
  return { desfeitas: n, ficou: [...new Set(ficou)] };
}

/* ---------- ferramentas ---------- */
const plural = (n, um_, varios) => `${n} ${n === 1 ? um_ : varios}`;
const lista = (v, nome, max = MAX_LOTE) => { if (!Array.isArray(v) || !v.length) throw bad(`"${nome}" veio vazio`); if (v.length > max) throw bad(`no máximo ${max} por chamada`); return v; };
const comLocal = (local, fn) => { try { return fn(); } catch (e) { if (e instanceof AuthError) throw bad(`${local}: ${e.message}`); throw e; } };
const contar = ids => ORDEM.filter(n => ids.some(([m]) => m === n)).map(n => { const q = ids.filter(([m]) => m === n).length, [a, b] = { projeto: ['projeto', 'projetos'], curso: ['curso ou mentoria', 'cursos e mentorias'], categoria: ['categoria', 'categorias'], modulo: ['módulo', 'módulos'], aula: ['aula', 'aulas'] }[n]; return plural(q, a, b); }).join(', ');
const comAvisos = avisos => (avisos.length ? `\nATENÇÃO:\n- ${avisos.join('\n- ')}` : '');

const umProduto = (area, id) => { if (um('produto', id)?.area_id !== area) throw bad(`não existe produto com id ${id}`); return getProduto(id); };

const FERRAMENTAS = {
  ver_estrutura(area, { nivel, id }) {
    const l = linhas(area, nivel ? { nivel, item: existe(area, nivel, id) } : null);
    return { text: l.slice(0, 1500).map(x => x.t).join('\n') + (l.length > 1500 ? `\n… (mais ${l.length - 1500} itens: peça um nível de cada vez)` : '') || '(nenhum projeto ainda)', label: '📖 Leu a estrutura' };
  },
  ler_itens(area, { itens }) {
    const r = lista(itens, 'itens', MAX_LER).map(({ nivel, id }) => {
      existe(area, nivel, id); const x = getItem(nivel, id), o = { nivel, id: x.id };
      for (const k of camposDoNivel(nivel)) o[k] = k === 'ativo' ? !!x.ativo : k === 'duracao' ? (x.duracao ? relogio(x.duracao) : '') : x[NO_BANCO[k] || k];
      for (const p of ['capa', ...Object.keys(IMAGENS)]) if (x[p]) o[p] = x[p].nome;
      if (nivel === 'aula') o.anexos = anexosDe('aula', x.id).map(a => ({ id: a.id, nome: a.nome }));
      return o;
    });
    return { text: `<itens>\n${JSON.stringify(r, null, 1).slice(0, 120000)}\n</itens>`, label: `📖 Leu ${r.length === 1 ? r[0].titulo : plural(r.length, 'item', 'itens')}` };
  },
  criar_itens(area, { dentro_de, itens }, chave, medidas) {
    const raiz = dentro_de?.nivel ? existe(area, dentro_de.nivel, dentro_de.id) : null, primeiro = raiz ? NIVEIS[dentro_de.nivel].filho : 'projeto';
    if (!primeiro) throw bad('uma aula não tem itens dentro');
    lista(itens, 'itens');
    const ids = [], avisos = [], saida = [];
    const criar = (nivel, o, pai, d, local) => {
      if (!o || typeof o !== 'object') throw bad(`${local}: cada item é um objeto com "titulo"`);
      const aqui = `${local}${NIVEIS[nivel].nome} ${aspas(o.titulo || '(sem título)')}`;
      if (ids.length >= MAX_LOTE) throw bad(`no máximo ${MAX_LOTE} itens por chamada, contando os de dentro: divida em mais chamadas`);
      const x = comLocal(aqui, () => { const c = camposDe(nivel, o, medidas); avisos.push(...c.avisos.map(a => `${aqui}: ${a}`)); return createItem(nivel, { ...c.dados, pai, area }); });
      ids.push([nivel, x.id]); saida.push(`${'  '.repeat(d)}[${nivel} ${x.id}] ${aspas(x.titulo)}`);
      const f = NIVEIS[nivel].filho;
      if (o.filhos?.length && !f) throw bad(`${aqui}: uma aula não tem itens dentro`);
      for (const y of Array.isArray(o.filhos) ? o.filhos : []) criar(f, y, x.id, d + 1, `${aqui} › `);
    };
    comDiario(chave, ORDEM, () => itens.forEach(o => criar(primeiro, o, raiz?.id, 0, '')));
    return { text: `Criados (${contar(ids)}):\n${saida.join('\n')}${comAvisos(avisos)}`, label: `✚ Criou ${contar(ids)}`, mudou: true };
  },
  editar_itens(area, { alteracoes }, chave, medidas) {
    const avisos = [], feitos = [];
    lista(alteracoes, 'alteracoes');
    comDiario(chave, [...new Set(alteracoes.map(a => a?.nivel))].filter(n => Object.hasOwn(NIVEIS, n)), () => {
      for (const a of alteracoes) {
        const x = existe(area, a?.nivel, a?.id), aqui = `${NIVEIS[a.nivel].nome} ${aspas(x.titulo)}`;
        const novo = comLocal(aqui, () => {
          const c = camposDe(a.nivel, a, medidas, x); avisos.push(...c.avisos.map(t => `${aqui}: ${t}`));
          if (!Object.keys(c.dados).length) { if (c.avisos.length) return null; throw bad('nenhum campo para mudar'); }
          return { x: updateItem(a.nivel, x.id, c.dados), campos: Object.keys(c.dados) };
        });
        if (novo) feitos.push({ nivel: a.nivel, id: x.id, titulo: novo.x.titulo, dados: Object.fromEntries([...novo.campos, ...(novo.campos.includes('video_url') ? ['duracao'] : [])].map(k => [k, novo.x[k]])) });
      }
    });
    return { text: `Alterados: ${feitos.map(f => `[${f.nivel} ${f.id}] ${aspas(f.titulo)} (${Object.keys(f.dados).join(', ')})`).join('; ') || 'nenhum'}.${comAvisos(avisos)}`, label: feitos.length ? `📝 Editou ${feitos.length === 1 ? feitos[0].titulo : contar(feitos.map(f => [f.nivel]))}` : '⚠ Nada foi alterado', isError: !feitos.length, mudou: feitos.length > 0, feitos };
  },
  clonar_itens(area, { itens }, chave) {
    const saida = [], antes = [];
    lista(itens, 'itens', 50);
    comDiario(chave, ORDEM, () => {
      for (const { nivel, id, destino_id, titulo } of itens) {
        const x = existe(area, nivel, id), novo = comLocal(`${NIVEIS[nivel].nome} ${aspas(x.titulo)}`, () => cloneItem(nivel, id, { pai: destino_id ?? undefined, titulo: titulo ?? undefined }));
        antes.push([nivel]); saida.push(...linhas(area, { nivel, item: um(nivel, novo) }).map(l => l.t));
      }
    });
    return { text: `Clonados com tudo o que havia dentro. As cópias:\n${saida.slice(0, 600).join('\n')}${saida.length > 600 ? '\n… (use ver_estrutura para o restante)' : ''}`, label: `⧉ Clonou ${contar(antes)}`, mudou: true };
  },
  organizar_itens(area, { nivel, destino_id, ids }, chave) {
    if (!Object.hasOwn(NIVEIS, nivel)) throw bad('nível inválido');
    lista(ids, 'ids', 500).forEach(i => existe(area, nivel, i));
    if (NIVEIS[nivel].pai) existe(area, NIVEIS[nivel].pai, destino_id);
    comDiario(chave, [nivel], () => arrange(nivel, destino_id, ids));
    const ordem = db.prepare(`SELECT id, titulo FROM ${TAB[nivel]} WHERE ${NIVEIS[nivel].pai ? 'pai_id' : 'area_id'} = ? ORDER BY ordem, id`).all(NIVEIS[nivel].pai ? Number(destino_id) : area);
    return { text: `Ordem atual: ${ordem.map(x => `[${nivel} ${x.id}] ${aspas(x.titulo)}`).join(', ')}`, label: `⇅ Organizou ${contar(ids.map(() => [nivel]))}`, mudou: true };
  },
  ver_produtos(area, { ids }) {
    const r = (ids?.length ? lista(ids, 'ids', 50).map(i => umProduto(area, i)) : listProdutos(area).slice(0, 50)).map(p => ({ id: p.id, ...produtoNoForm(p), ativo: !!p.ativo, imagens: Object.keys(IMAGENS).filter(k => p[k]) }));
    return { text: `<produtos>\n${JSON.stringify(r, null, 1).slice(0, 120000)}\n</produtos>`, label: `📖 Leu ${plural(r.length, 'produto', 'produtos')}` };
  },
  salvar_produtos(area, { produtos }, chave) {
    const feitos = [], novos = [];
    lista(produtos, 'produtos', 100);
    comDiario(chave, ['produto'], () => {
      for (const o of produtos) {
        if (!o || typeof o !== 'object') throw bad('cada produto é um objeto');
        const { id, aproveitar_de, ...resto } = o, dados = Object.fromEntries(Object.entries(resto).filter(([, v]) => v !== undefined && v !== null)), fora = Object.keys(dados).filter(k => !CAMPOS_PRODUTO.includes(k));
        if (fora.length) throw bad(`produto não tem o campo "${fora[0]}". Campos: ${CAMPOS_PRODUTO.join(', ')}`);
        const antes = id ? umProduto(area, id) : null, p = comLocal(`produto ${aspas(dados.titulo || antes?.titulo || '(sem título)')}`, () => {
          if (antes && !Object.keys(dados).length) throw bad('nenhum campo para mudar');
          return antes ? regras('produto').mudar(id, dados) : regras('produto').criar({ ...dados, aproveitar_de, area });
        });
        if (!antes) novos.push(p);
        const form = produtoNoForm(p); feitos.push({ nivel: 'produto', id: p.id, p, dados: antes ? Object.fromEntries(Object.keys(dados).map(k => [k, form[k]])) : form });
      }
    });
    const mudados = feitos.length - novos.length, oQue = [novos.length && `criou ${plural(novos.length, 'produto', 'produtos')}`, mudados && `editou ${plural(mudados, 'produto', 'produtos')}`].filter(Boolean).join(' e ');
    return { text: `Gravados:\n${feitos.map(f => linhaProduto(f.p)).join('\n')}`, label: `🏷 ${oQue[0].toUpperCase()}${oQue.slice(1)}`, mudou: true, feitos: feitos.map(({ p, ...f }) => f) };
  },
  // nas exclusões, o navegador já pediu a confirmação ao usuário
  excluir_produtos(area, { ids }) {
    const alvos = [...new Map(lista(ids, 'ids').map(i => umProduto(area, i)).map(p => [p.id, p])).values()]; alvos.forEach(p => regras('produto').excluir(p.id));
    return { text: `Excluídos: ${alvos.map(p => aspas(p.titulo)).join('; ')}.`, label: `🗑 Excluiu ${plural(alvos.length, 'produto', 'produtos')}`, mudou: true };
  },
  excluir_itens(area, { itens }) {
    const alvos = lista(itens, 'itens').map(({ nivel, id }) => ({ nivel, x: existe(area, nivel, id) }));
    for (const { nivel, x } of alvos) if (um(nivel, x.id)) deleteItem(nivel, x.id);   // pode já ter saído junto com o pai
    return { text: `Excluídos: ${alvos.map(a => `${NIVEIS[a.nivel].nome} ${aspas(a.x.titulo)}`).join('; ')}.`, label: `🗑 Excluiu ${contar(alvos.map(a => [a.nivel]))}`, mudou: true };
  },
};

// erro de regra volta como texto, para a IA corrigir e tentar de novo. undoable: há algo no diário deste pedido
export function executar(user, nome, input, run, medidas, pedida) {
  if (!Object.hasOwn(FERRAMENTAS, nome)) return { text: `Erro: a ferramenta ${nome} não existe`, label: `⚠ ${nome}`, isError: true };
  const area = areaPedida(user, pedida), chave = chaveDe(user, run);
  try { const r = FERRAMENTAS[nome](area, input && typeof input === 'object' ? input : {}, chave, medidas); return { ...r, undoable: diarios().has(chave) }; }
  catch (e) {
    if (!(e instanceof AuthError)) { console.error('membros-ia:', e); return { text: 'Erro interno. Nada desta chamada foi gravado.', label: '⚠ Erro interno', isError: true }; }
    return { text: `Erro: ${e.message}${nome.startsWith('excluir_') ? '' : '. Nada desta chamada foi gravado.'}`, label: `⚠ ${e.message}`, isError: true };
  }
}
