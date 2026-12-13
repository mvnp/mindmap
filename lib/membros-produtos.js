// Produtos: o que se vende. O da Academy libera um ou mais cursos, e o mesmo curso pode estar em vários. O do Catalog (sistema ≠ 'membros', sem Academy, só do master) libera uma ferramenta.
// A venda acontece no checkout de fora; o acesso sai quando a compra é registrada (lib/compras.js). As operações têm a mesma forma das de lib/membros.js, para as rotas e a IA servirem aos dois.
import { db, tx } from './db.js';
import { rm } from './conteudo.js';
import * as itens from './membros.js';
import { FERRAMENTAS } from './ferramentas.js';
import { areaPedida, areaPadrao, gere, visiveis } from './membros-areas.js';
import { bad, comArquivos, areaDoItem, imagensDe, linha, link, missing, opcao, separar, soltarArquivos, texto, trocarArquivos, um } from './membros.js';
import { IMAGENS, MAX, NIVEIS, centavosDe, hashtagsDe } from './membros-core.js';

const TETO = 100_000_000, PAPEIS = Object.keys(IMAGENS);   // teto: R$ 1 milhão
export const cursosDe = id => db.prepare('SELECT curso_id FROM membros_produto_cursos WHERE produto_id = ? ORDER BY ordem, curso_id').all(id).map(r => r.curso_id);
export function setCursos(id, cursos) {
  db.prepare('DELETE FROM membros_produto_cursos WHERE produto_id = ?').run(id);
  cursos.forEach((c, i) => db.prepare('INSERT INTO membros_produto_cursos (produto_id, curso_id, ordem) VALUES (?,?,?)').run(id, c, i));
}
export const caracteristicasDe = id => db.prepare('SELECT nome, valor FROM produto_caracteristicas WHERE produto_id = ? ORDER BY ordem, id').all(id).map(c => ({ ...c }));
export function setCaracteristicas(id, l) {
  db.prepare('DELETE FROM produto_caracteristicas WHERE produto_id = ?').run(id);
  l.forEach((c, i) => db.prepare('INSERT INTO produto_caracteristicas (produto_id, nome, valor, ordem) VALUES (?,?,?,?)').run(id, c.nome, c.valor, i));
}
// [{ nome, valor }]; linha toda vazia é ignorada
function lerCaracteristicas(v) {
  if (!Array.isArray(v) || v.some(c => !c || typeof c !== 'object')) throw bad('Características inválidas');
  const l = v.map(c => ({ nome: linha(c.nome, MAX.caracteristica, 'Característica'), valor: linha(c.valor, MAX.caracteristica_valor, 'Valor da característica') })).filter(c => c.nome || c.valor);
  if (l.some(c => !c.nome)) throw bad('Toda característica precisa de um nome');
  if (l.length > MAX.caracteristicas) throw bad(`No máximo ${MAX.caracteristicas} características por produto`);
  return l;
}
const achar = id => { const x = um('produto', id); if (!x) throw missing(); return x; };
export function getProduto(id) {
  const x = achar(id), { capa, ...img } = imagensDe('produto', x.id);
  return { ...x, hashtags: x.hashtags ? x.hashtags.split(',') : [], cursos: cursosDe(x.id), caracteristicas: caracteristicasDe(x.id), ...img };
}
// area: só os dela; sem ela, todos
const emOrdem = area => db.prepare(`SELECT id FROM membros_produtos ${area === undefined ? '' : 'WHERE area_id IS ?'} ORDER BY ordem, id`).all(...(area === undefined ? [] : [area])).map(r => r.id);
export const listProdutos = area => emOrdem(area).map(getProduto);
// o que a tela usa: quem gere a Academy vê todos os dela; o aluno, só os que estão à venda nas Academies dele, sem o que é de uso interno
export function produtosPara(user, area) {
  const ve = visiveis(user), l = listProdutos(area).filter(p => ve(p.area_id)).map(({ area_id, ...p }) => ({ ...p, area: area_id, ativo: !!p.ativo, ...Object.fromEntries(PAPEIS.map(k => [k, p[k]?.id ?? null])) }));
  return l.filter(p => gere(user, p.area) || (p.ativo && p.cursos.length)).map(p => { if (gere(user, p.area)) return p; const { feed, story, hashtags, ordem, created_at, updated_at, ...r } = p; return r; });
}

const inteiro = (v, max, nome) => { const n = v === '' || v === null ? 0 : Number(v); if (!Number.isInteger(n) || n < 0 || n > max) throw bad(`${nome}: informe um número inteiro de 0 a ${max}`); return n; };
const dinheiro = (v, nome) => { const c = centavosDe(v); if (c === null || c > TETO) throw bad(`${nome}: informe um valor em reais, como 497,00`); return c; };
function prazo(v) {
  let t = linha(v, 40, 'Fim da oferta'); if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += 'T23:59';
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?$/.exec(t), d = m && new Date(`${m[1]}:00Z`);
  if (!d || Number.isNaN(+d) || d.toISOString().slice(0, 16) !== m[1]) throw bad('Fim da oferta: informe o dia e a hora');
  return m[1];
}
// antes: o produto que já existe (campo não enviado fica como está). Inativo, vale salvar incompleto; à venda, não
function campos(b, antes, area) {
  const tem = k => b[k] !== undefined, v = (k, padrao = '') => (tem(k) ? b[k] : antes?.[k] ?? padrao);
  const o = {
    titulo: linha(v('titulo'), MAX.titulo, 'Título'), resumo: texto(v('resumo'), MAX.resumo, 'Resumo'), descricao: texto(v('descricao'), MAX.descricao, 'Descrição'), hashtags: hashtagsDe(v('hashtags')).join(','),
    landing: link(v('landing'), 'Link da landing page'), checkout: link(v('checkout'), 'Link do checkout'),
    preco: tem('preco') ? dinheiro(b.preco, 'Valor') : antes?.preco ?? 0, desconto_tipo: opcao(v('desconto_tipo', 'percentual'), ['percentual', 'valor'], 'Tipo de desconto'),
    condicao: linha(v('condicao'), MAX.condicao, 'Condição de pagamento'), selo: linha(v('selo'), MAX.selo, 'Selo'),
    acesso_dias: inteiro(v('acesso_dias', 0), 3650, 'Prazo de acesso (dias)'), garantia_dias: inteiro(v('garantia_dias', 0), 365, 'Garantia (dias)'), ativo: v('ativo', 1) ? 1 : 0,
  };
  if (!o.titulo) throw bad('Informe o título');
  // trocar só o tipo mudaria o valor calado: 10% viraria R$ 0,10
  if (antes?.desconto && o.desconto_tipo !== antes.desconto_tipo && !tem('desconto')) throw bad('Ao trocar o tipo de desconto, informe também o desconto');
  o.desconto = !tem('desconto') ? antes?.desconto ?? 0 : o.desconto_tipo === 'valor' ? dinheiro(b.desconto, 'Desconto') : inteiro(String(b.desconto ?? '').replace('%', '').trim(), 99, 'Desconto (%)');
  if (o.desconto && o.desconto_tipo === 'valor' && o.desconto >= o.preco) throw bad('O desconto precisa ser menor que o valor do produto');
  o.oferta_fim = prazo(v('oferta_fim'));
  if (!o.desconto && o.oferta_fim) {
    if (tem('oferta_fim') && o.oferta_fim !== antes?.oferta_fim) throw bad('O fim da oferta é o fim do desconto: informe também o desconto');
    o.oferta_fim = '';   // tiraram só o desconto: a data sai junto
  }
  const l = tem('cursos') ? b.cursos : antes ? cursosDe(antes.id) : [];
  const sistema = v('sistema', 'membros'), academy = sistema === 'membros'; o.sistema = opcao(sistema, FERRAMENTAS.map(f => f.id), 'Sistema');
  if (academy !== (area != null)) throw bad(academy ? 'Produto de curso é criado dentro da Academy' : 'Este produto é do Catalog');
  if (!Array.isArray(l) || l.some(c => areaDoItem('curso', c) !== area)) throw bad('Curso inválido');
  const cursos = [...new Set(l.map(Number))];
  if (o.ativo) {
    const falta = [academy && !cursos.length && 'ao menos um curso ou mentoria', !o.preco && 'o valor', !o.checkout && 'o link do checkout'].filter(Boolean);
    if (falta.length) throw bad(`Para deixar à venda, informe ${falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}. Ou salve como inativo e complete depois.`);
  }
  return { o, cursos, caract: lerCaracteristicas(b.caracteristicas ?? []) };
}

// aproveitar_de: id de um curso. O que não veio preenchido (textos, hashtags e capas) sai dele
function doCurso({ aproveitar_de, ...b }, area) {
  if (!aproveitar_de) return b;
  const c = um('curso', aproveitar_de); if (!c || areaDoItem('curso', c.id) !== area) throw bad(`não existe curso com id ${aproveitar_de}`);
  const r = { ...b, cursos: b.cursos?.length ? b.cursos : [c.id] }, i = imagensDe('curso', c.id);
  for (const k of ['titulo', 'resumo', 'descricao', 'hashtags']) if (!r[k]?.length) r[k] = c[k];
  r.reusar = { ...Object.fromEntries(PAPEIS.filter(p => i[p]).map(p => [p, i[p].id])), ...b.reusar };
  return r;
}
function createProduto({ area = areaPadrao(), ...dados }, files = []) {
  const { remover, tirar, reusar, ...b } = doCurso(dados, area), { o, cursos, caract } = campos(b, null, area), arq = separar('produto', files, reusar, area);
  return getProduto(comArquivos(gravar => {
    o.ordem = db.prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM membros_produtos').get().n;
    o.area_id = area;
    const k = Object.keys(o), id = Number(db.prepare(`INSERT INTO membros_produtos (${k.join(', ')}) VALUES (${k.map(() => '?').join(',')})`).run(...k.map(c => o[c])).lastInsertRowid);
    setCursos(id, cursos); setCaracteristicas(id, caract); trocarArquivos('produto', id, arq, {}, gravar);
    return id;
  }));
}
function updateProduto(id, { remover, tirar, reusar, ...b }, files = []) {
  const x = achar(id), { o, cursos, caract } = campos(b, x, x.area_id), arq = separar('produto', files, reusar, x.area_id);
  const sair = comArquivos(gravar => {
    const k = Object.keys(o);
    db.prepare(`UPDATE membros_produtos SET ${k.map(c => `${c} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...k.map(c => o[c]), x.id);
    if (b.cursos !== undefined) setCursos(x.id, cursos);
    if (b.caracteristicas !== undefined) setCaracteristicas(x.id, caract);
    return trocarArquivos('produto', x.id, arq, { tirar }, gravar);
  });
  sair.forEach(rm);
  return getProduto(x.id);
}
const ordenar = ids => ids.forEach((i, n) => db.prepare('UPDATE membros_produtos SET ordem = ? WHERE id = ?').run(n + 1, i));
function moveProduto(id, d) {
  const x = achar(id);
  tx(() => { const ids = emOrdem(x.area_id), k = ids.indexOf(x.id), j = k + (Number(d) < 0 ? -1 : 1); if (j >= 0 && j < ids.length) { [ids[k], ids[j]] = [ids[j], ids[k]]; ordenar(ids); } });
}
// a cópia nasce inativa, para não ir à venda duas vezes, e fica logo depois do original
function cloneProduto(id) {
  const p = getProduto(id);
  return tx(() => {
    const ids = emOrdem(p.area_id);
    const n = createProduto({ ...p, area: p.area_id, titulo: `${p.titulo.slice(0, MAX.titulo - 8)} (cópia)`, ativo: 0, preco: p.preco / 100, desconto: p.desconto_tipo === 'valor' ? p.desconto / 100 : p.desconto,
      reusar: Object.fromEntries(PAPEIS.filter(k => p[k]).map(k => [k, p[k].id])) });
    ids.splice(ids.indexOf(p.id) + 1, 0, n.id); ordenar(ids);
    return n;
  });
}
function deleteProduto(id) {
  const x = achar(id), limpar = tx(() => { const f = soltarArquivos('produto', [x.id]); db.prepare('DELETE FROM membros_produtos WHERE id = ?').run(x.id); return f; });
  limpar();
}

// as mesmas operações para um nível do conteúdo ou para o produto, sem conferir quem pede
const operacoes = nivel => (nivel === 'produto'
  ? { ler: getProduto, criar: createProduto, mudar: updateProduto, mover: moveProduto, clonar: cloneProduto, excluir: deleteProduto }
  : { ler: id => itens.getItem(nivel, id), criar: (b, f) => itens.createItem(nivel, b, f), mudar: (id, b, f) => itens.updateItem(nivel, id, b, f), mover: (id, d) => itens.moveItem(nivel, id, d), clonar: id => itens.getItem(nivel, itens.cloneItem(nivel, id)), excluir: id => itens.deleteItem(nivel, id) });
// Com `user`, só no que é das Academies dele (o master, em todas): as rotas e as ferramentas da IA passam por aqui. Item de outra Academy responde como se não existisse
export function regras(nivel, user) {
  const r = operacoes(nivel); if (!user) return r;
  if (nivel !== 'produto' && !Object.hasOwn(NIVEIS, nivel)) throw bad('nível inválido');
  const exige = (n, id) => { const a = areaDoItem(n, id); if (a === undefined || !gere(user, a)) throw missing(); }, pai = NIVEIS[nivel]?.pai;
  return {
    ...Object.fromEntries(Object.entries(r).map(([k, fn]) => [k, (id, ...a) => { exige(nivel, id); return fn(id, ...a); }])),
    criar({ area, ...b }, files) {
      if (nivel === 'produto' && b.sistema && b.sistema !== 'membros') { if (!user.master) throw bad('Só o master cadastra produtos no Catalog'); return r.criar({ ...b, cursos: [], aproveitar_de: undefined, area: null }, files); }
      if (pai) exige(pai, b.pai); return r.criar(pai ? b : { ...b, area: areaPedida(user, area) }, files); },
  };
}
