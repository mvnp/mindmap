'use client';
// Assistente de IA do modo Editar: as ferramentas de banco rodam no servidor (lib/membros-lote.js); aqui ficam as de tela, arquivo e vídeo.
// Mora na moldura, e não na tela, para o trabalho não parar quando a página muda.
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { IMAGENS, NIVEIS, NO_BANCO, camposDoNivel, lerVideo, nomeDe, relogio } from '@/lib/membros-core';
import { clean, htmlParaTexto, isEmptyHtml, textoParaHtml } from '@/lib/rich';
import AiAssistant from '../AiAssistant';
import { call } from '../api';
import { Confirm } from '../roadmap/Modals';
import { NaMoldura, useMembros } from './Shell';
import { medirVideo } from './video';

const ROTULO = { titulo: 'título', descricao: 'descrição', conteudo: 'conteúdo', endereco: 'endereço', nivel_curso: 'nível', video_url: 'vídeo', duracao: 'duração', preco: 'valor', desconto_tipo: 'tipo de desconto', oferta_fim: 'fim da oferta', condicao: 'condição', acesso_dias: 'acesso', garantia_dias: 'garantia' };
const ok = (text, label, extra) => ({ text, label, ...extra });
const TAG = /<\/?(p|br|h[1-6]|ul|ol|li|strong|b|em|i|u|s|blockquote|pre|code|a|div|span)(\s[^>]*)?\/?>/i;   // sem nenhuma destas, é texto puro, mesmo que traga um <nome>
const html = t => { const h = TAG.test(t) ? clean(t) : textoParaHtml(t); return isEmptyHtml(h) ? '' : h; };
// percorre itens e filhos: limpa o HTML e junta os vídeos sem duração
function preparar(o, links) {
  if (Array.isArray(o)) return o.map(x => preparar(x, links));
  if (!o || typeof o !== 'object') return o;
  const r = { ...o };
  if (typeof r.conteudo === 'string') r.conteudo = html(r.conteudo);
  if (r.video_url && !r.duracao && lerVideo(r.video_url)?.provedor === 'youtube') links.add(r.video_url);
  if (r.filhos) r.filhos = preparar(r.filhos, links);
  return r;
}
const base64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('não consegui ler o arquivo')); r.readAsDataURL(f); });

export default function Assistente() {
  const { user, area, editar, formulario } = useMembros(), router = useRouter();
  const [ocupado, setOcupado] = useState(false), [pergunta, setPergunta] = useState(null);   // { nomes, responder, texto? }
  const medidos = useRef(new Map()), run = useRef(null);
  // a Academy em que o pedido começou: o master pode abrir outra enquanto a IA trabalha
  const fixa = useRef(null); if (!ocupado && area?.gere) fixa.current = area;

  // quatro vídeos por vez. Guarda o que já leu nesta visita
  const medir = async (links, rt) => {
    const fila = [...links].filter(l => !medidos.current.get(l)?.duracao);
    await Promise.all(Array.from({ length: Math.min(4, fila.length) }, async () => { while (fila.length) { await rt.gate(); const l = fila.shift(); if (!l) return; const v = lerVideo(l); medidos.current.set(l, await medirVideo(v.provedor, v.id)); } }));
  };
  const anexo = (rt, nome) => { const f = rt.attachments.get(nome); if (!f) throw new Error(`não há "${nome}" entre os anexos do chat. Anexos: ${[...rt.attachments.keys()].join(', ') || 'nenhum'}. Depois de recarregar a página, o usuário precisa anexar de novo`); return f; };
  const noServidor = async (name, input, rt) => {
    const links = new Set(), limpo = { ...input };
    for (const k of ['itens', 'alteracoes']) if (limpo[k]) limpo[k] = preparar(limpo[k], links);
    if (links.size) await medir(links, rt);
    await rt.gate();
    const r = await call('/api/membros/ia', 'POST', { name, input: limpo, run: rt.run, area: fixa.current.id, medidas: Object.fromEntries([...links].map(l => [l, medidos.current.get(l)?.duracao || 0])) });
    const f = formulario.current;   // o item alterado está aberto num modal: os campos acompanham, para Salvar não trazer o texto velho de volta
    for (const x of r.feitos || []) if (f && f.nivel === x.nivel && f.id === x.id) f.aplicar(x.dados, true);
    if (r.mudou) router.refresh();
    return r;
  };

  const TELA = {
    async excluir_itens({ itens }, rt) {
      if (!Array.isArray(itens) || !itens.length) throw new Error('"itens" veio vazio');
      const tudo = await call('/api/membros'), nomes = itens.map(({ nivel, id }) => { const x = acharItem(tudo, nivel, id); if (!x) throw new Error(`não existe ${NIVEIS[nivel]?.nome || nivel} com id ${id}`); return `${NIVEIS[nivel].nome} “${x.titulo}”`; });
      const sim = await new Promise(responder => setPergunta({ nomes, responder }));
      if (!sim) return ok('O usuário NÃO confirmou a exclusão. Nada foi excluído; não tente de novo sem ele pedir.', '✋ Exclusão cancelada');
      return noServidor('excluir_itens', { itens }, rt);
    },
    async excluir_produtos({ ids }, rt) {
      if (!Array.isArray(ids) || !ids.length) throw new Error('"ids" veio vazio');
      const tudo = await call('/api/membros/produtos'), nomes = ids.map(id => { const x = tudo.find(p => p.id === Number(id)); if (!x) throw new Error(`não existe produto com id ${id}`); return `produto “${x.titulo}”`; });
      const sim = await new Promise(responder => setPergunta({ nomes, responder, texto: 'Os cursos continuam, e quem já tem o acesso não perde nada. Não dá para desfazer.' }));
      if (!sim) return ok('O usuário NÃO confirmou a exclusão. Nada foi excluído; não tente de novo sem ele pedir.', '✋ Exclusão cancelada');
      return noServidor('excluir_produtos', { ids }, rt);
    },
    async ler_videos({ links }, rt) {
      if (!Array.isArray(links) || !links.length) throw new Error('"links" veio vazio'); if (links.length > 50) throw new Error('no máximo 50 por chamada');
      const bons = links.filter(l => lerVideo(l)?.provedor === 'youtube'); await medir(bons, rt);
      return ok(links.map(l => { const v = medidos.current.get(l); return !bons.includes(l) ? `${l}: não é um vídeo do YouTube (por enquanto, só ele é aceito)` : v?.duracao ? `${l}: ${JSON.stringify(v.titulo)} · ${relogio(v.duracao)}` : `${l}: não consegui ler (${v?.erro || 'sem resposta'})`; }).join('\n'), `▶ Leu ${links.length} ${links.length === 1 ? 'vídeo' : 'vídeos'}`);
    },
    async adicionar_arquivos({ arquivos }, rt) {
      if (!Array.isArray(arquivos) || !arquivos.length) throw new Error('"arquivos" veio vazio');
      const feitos = []; let erro = '';
      for (const a of arquivos) {
        await rt.gate();
        try {
          const f = a.do_chat ? anexo(rt, a.do_chat) : a.campo === 'anexo' && a.nome && a.texto ? new File([a.texto], a.nome, { type: 'text/plain' }) : null;
          if (!f) throw new Error('informe "do_chat" ou, para anexo, "nome" e "texto"');
          const fd = new FormData(); fd.append('dados', '{}'); fd.append(a.campo === 'anexo' ? 'arquivos' : a.campo, f, a.do_chat || a.nome);
          const x = await call(`/api/membros/itens/${a.nivel}/${a.id}`, 'PATCH', fd); feitos.push(`${a.campo} em ${a.nivel} "${x.titulo}"`);
        } catch (e) { if (e.stop) throw e; erro = `${a.campo} em ${a.nivel} ${a.id}: ${e.message}`; break; }
      }
      if (feitos.length) router.refresh();
      return ok(`${feitos.length ? `Gravados: ${feitos.join('; ')}.` : ''}${erro ? ` Erro: ${erro}. Os seguintes não foram processados.` : ''}`, erro ? `⚠ ${erro}` : `📎 Adicionou ${feitos.length} ${feitos.length === 1 ? 'arquivo' : 'arquivos'}`, { isError: !!erro });
    },
    async remover_arquivos({ nivel, id, campos = [], anexos = [] }) {
      const fd = new FormData(); fd.append('dados', JSON.stringify({ tirar: campos, remover: anexos }));
      const x = await call(`/api/membros/itens/${nivel}/${id}`, 'PATCH', fd); router.refresh();
      return ok(`Arquivos de "${x.titulo}" agora: ${['capa', ...Object.keys(IMAGENS)].filter(k => x[k]).join(', ') || 'nenhuma imagem'}; anexos: ${(x.arquivos || []).map(a => `${a.id} "${a.nome}"`).join(', ') || 'nenhum'}.`, `🗑 Tirou arquivos de ${x.titulo}`);
    },
    async ler_anexo_do_chat({ nome }, rt) {
      const f = anexo(rt, nome);
      if (!/\.pdf$/i.test(nome)) throw new Error('só PDFs: textos e imagens já vieram na mensagem; planilhas e documentos do Word você não consegue ler (peça em PDF, CSV ou texto)');
      if (f.size > 5 * 1024 * 1024) throw new Error('o PDF passa de 5 MB');
      return ok(`Conteúdo de "${nome}".`, `📖 Leu ${nome}`, { document: await base64(f) });
    },
    async preencher_formulario(campos) {
      const f = formulario.current; if (!f) throw new Error('nenhum formulário está aberto: use editar_itens, criar_itens ou salvar_produtos');
      const aceita = camposDoNivel(f.nivel), nomes = Object.keys(campos), fora = nomes.filter(k => !aceita.includes(k));
      if (fora.length) throw new Error(`este formulário (${nomeDe(f.nivel)}) não tem: ${fora.join(', ')}. Campos: ${aceita.join(', ')}`);
      if (!nomes.length) throw new Error('nenhum campo informado');
      f.aplicar(Object.fromEntries(nomes.map(k => [NO_BANCO[k] || k, k === 'conteudo' ? html(String(campos[k])) : campos[k]])));
      return ok(`Campos preenchidos no formulário: ${nomes.join(', ')}. Ainda NÃO foi salvo: o usuário confere e clica em Salvar.`, `✍ Preencheu ${nomes.map(k => ROTULO[k] || k).join(', ')}`);
    },
    async abrir({ nivel, id }) {
      const x = acharItem(await call('/api/membros'), nivel, id); if (!x) throw new Error(`não existe ${NIVEIS[nivel]?.nome || nivel} com id ${id}`);
      if (formulario.current) throw new Error('há um formulário aberto na tela: não mude de página enquanto o usuário não o fechar');
      router.push(x.url); return ok(`Aberto: ${x.url}`, `↗ Abriu ${x.titulo}`);
    },
  };

  const api = useRef(null);
  api.current = {
    readOnly: false, reset: () => {}, end: () => {}, begin: () => {},
    context: async () => {
      const { texto } = await call(`/api/membros/ia?rota=${encodeURIComponent(window.location.pathname)}`), f = formulario.current;
      if (!f) return texto;
      const v = f.valores(), campos = Object.fromEntries(camposDoNivel(f.nivel).map(k => [k, k === 'conteudo' ? v.conteudo : v[NO_BANCO[k] || k]]));
      return `${texto}\n<formulario_aberto nivel="${f.nivel}" ${f.id ? `id="${f.id}"` : `novo="sim"${f.nivel === 'produto' ? '' : ` dentro_do_id="${f.pai ?? ''}"`}`}>\n${JSON.stringify({ ...campos, ...(campos.conteudo ? { conteudo: htmlParaTexto(campos.conteudo) } : {}) }, null, 1)}\n</formulario_aberto>`;
    },
    exec: async (name, input, rt) => {
      run.current = rt.run;
      try { return await (Object.hasOwn(TELA, name) ? TELA[name](input || {}, rt) : noServidor(name, input, rt)); }
      catch (e) { if (e.stop) throw e; return { text: `Erro: ${e.message}`, label: `⚠ ${e.message}`, isError: true }; }
    },
    undoContent: async () => {
      try { const r = await call('/api/membros/ia/desfazer', 'POST', { run: run.current }); router.refresh(); return { restored: r.desfeitas, errors: r.ficou.length ? [`${r.ficou.map(t => `“${t}”`).join(', ')} foi mudado depois e ficou como está`] : [] }; }
      catch (e) { return { restored: 0, errors: [e.message] }; }
    },
  };
  const responder = v => { pergunta?.responder(v); setPergunta(null); };

  if ((!editar && !ocupado) || !fixa.current) return null;   // trocou para Visualizar no meio do trabalho: continua até terminar
  return (
    <>
      <AiAssistant key={fixa.current.id} api={api} scope="membros" storageKey={`mm:ai:mb:${user.id}${fixa.current.minha ? '' : `:${fixa.current.id}`}`} onBusy={setOcupado} />
      {pergunta && <NaMoldura><div className="mb-acima"><Confirm title={pergunta.nomes.length === 1 ? 'A IA vai excluir 1 item' : `A IA vai excluir ${pergunta.nomes.length} itens`} onConfirm={async () => responder(true)} onClose={() => responder(false)}
        text={`${pergunta.nomes.slice(0, 12).join(', ')}${pergunta.nomes.length > 12 ? ` e mais ${pergunta.nomes.length - 12}` : ''}. ${pergunta.texto || 'Sai também tudo o que há dentro, com os arquivos, os comentários e o progresso dos alunos. Não dá para desfazer.'}`} /></div></NaMoldura>}
    </>
  );
}

// item da árvore pelo nível e id
function acharItem(arvore, nivel, id) {
  let l = arvore;
  for (const [n, filhos] of [['projeto', 'cursos'], ['curso', 'categorias'], ['categoria', 'modulos'], ['modulo', 'aulas'], ['aula']]) { if (n === nivel) return l.find(x => x.id === Number(id)); l = l.flatMap(x => x[filhos] || []); }
  return null;
}
