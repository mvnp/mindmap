'use client';
// Janelas do Kanban: quadro (nome e descrição), card em leitura e card em edição.
import { useEffect, useRef, useState } from 'react';
import { clean, isEmptyHtml, fmtSize, htmlParaTexto, textoParaHtml, TIPO_ICON } from '@/lib/rich';
import { COLUNAS, PRIORIDADES, TAGS_MAX, TAG_LETRAS, TITULO_MAX, coluna, corTag, doisNomes } from '@/lib/kanban-core';
import { RICH_TOOLS, FileSections } from '../ContentModal';
import RichText, { Texto, RICH_FULL } from '../RichText';
import { VoiceField } from '../Voice';
import AiField, { useProposta } from '../roadmap/AiField';
import { DateField, dataBR } from '../roadmap/Calendar';
import { Modal } from '../roadmap/Modals';
import { Avatar, ELO, FERRAMENTA, Icone, Prioridade, RELOGIO } from './Board';

const IA = { url: '/api/kanban/sugerir', semPesquisa: true };   // ✦ ao lado do microfone
const cardUrl = id => `/api/kanban/cards/${id}`;
const arquivoUrl = id => (f, q = '') => `${cardUrl(id)}/arquivos/${f.id}${q}`;
const quando = s => new Date(`${s.replace(' ', 'T')}Z`).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });   // o banco guarda em UTC
const MAX_ARQ = 25 * 1024 * 1024, MAX_ENVIO = 100 * 1024 * 1024, MAX_N = 20;
// a barra do Roadmap mais tachado, código e link, antes de "Limpar formatação"
const BARRA = [...RICH_FULL.slice(0, -1), ['strikeThrough', 'Tachado', <s key="s">S</s>], ['pre', 'Bloco de código', <span key="pre">{'</>'}</span>], ['link', 'Link', '🔗'], RICH_TOOLS.at(-1)];

export function BoardModal({ quadro, call, onSaved, onClose }) {
  const [nome, setNome] = useState(quadro?.nome || ''), [descricao, setDescricao] = useState(quadro?.descricao || ''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const q = await call(quadro ? `/api/kanban/quadros/${quadro.id}` : '/api/kanban/quadros', quadro ? 'PATCH' : 'POST', { nome, descricao }); onClose(); onSaved(q); }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  const ai = { ...IA, call, extra: { quadro: quadro?.id }, contexto: { 'Nome do quadro': nome, 'Descrição do quadro': descricao } };
  return (
    <Modal title={quadro ? 'Configurar quadro' : 'Novo quadro'} onClose={onClose} busy={busy}>
      <form className="rm-form" onSubmit={save}>
        <label>Nome<AiField ai={ai} campo="quadro.nome" disabled={busy} autoFocus maxLength={120} value={nome} onChange={setNome} placeholder="Ex.: Demandas de desenvolvimento" /></label>
        <label>Descrição<AiField ai={ai} campo="quadro.descricao" disabled={busy} multiline rows={3} maxLength={2000} value={descricao} onChange={setDescricao} placeholder="Para que serve este quadro (opcional)" /></label>
        <div className="modal-actions"><span className="msg bad" role="alert">{err}</span><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy || !nome.trim()}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}

function Historico({ lista }) {
  const texto = h => ({
    criado: () => `criou o card em ${coluna(h.status_para)?.nome}${h.detalhe ? ` (${h.detalhe})` : ''}`,
    movido: () => `moveu de ${coluna(h.status_de)?.nome} para ${coluna(h.status_para)?.nome}`,
    editado: () => `editou (${h.detalhe})`,
  }[h.acao]?.() || h.acao);
  return <section><h4>Histórico</h4><ul className="kb-hist">{lista.map(h => <li key={h.id}><small>{quando(h.created_at)}</small> <b>{doisNomes(h.usuario_nome)}</b> {texto(h)}</li>)}</ul></section>;
}
const Tag = ({ t, children }) => <span className="kb-tag" style={{ background: corTag(t) }}>{t}{children}</span>;

// busca o card completo; rev muda quando ele precisa ser relido
function useCard(id, rev, call) {
  const [r, setR] = useState({});
  useEffect(() => {
    let off = false;
    call(cardUrl(id)).then(card => !off && setR({ id, card }), e => !off && setR({ id, err: e.message }));
    return () => { off = true; };
  }, [id, rev, call]);
  return r.id === id ? r : {};
}

// tópico do mapa ou roadmap de onde o card foi enviado
function Origem({ o, pode, busy, onSoltar }) {
  const [certeza, setCerteza] = useState(false);
  return (
    <div className="kb-origem"><Icone d={ELO} />
      <span>{o.semAcesso ? `Vinculado a um ${o.tipo === 'mapa' ? 'tópico do Mindmap' : 'roadmap'} que você não pode abrir` : <>{o.tipo === 'mapa' ? 'Tópico do Mindmap' : 'Roadmap'}: <b>{o.nome || 'excluído do mapa'}</b> <small>em {o.contexto}</small></>}</span>
      {o.url && <a href={o.url}>{o.nome ? `Abrir no ${FERRAMENTA[o.tipo]}` : 'Abrir o mapa'}</a>}
      {pode && !certeza && <button type="button" title="O card e a origem continuam, sem ligação entre eles" onClick={() => setCerteza(true)}>Desvincular</button>}
      {pode && certeza && <><button type="button" disabled={busy} onClick={onSoltar}>Sim, desvincular</button><button type="button" disabled={busy} onClick={() => setCerteza(false)}>Não</button></>}
    </div>
  );
}

// ids: cards da mesma etapa, na ordem da tela, para as setas ← → · onMove(id, etapa): promessa
export function CardView({ id, ids, pode, call, onGo, onMove, onEdit, onMudou, onClose }) {
  const [rev, setRev] = useState(0), [movendo, setMovendo] = useState(false);
  const { card: c, err } = useCard(id, rev, call), k = ids.indexOf(id);
  const ir = d => { const x = ids[k + d]; if (k >= 0 && x) onGo(x); };
  const onKey = e => { if (/^(INPUT|TEXTAREA|SELECT|AUDIO)$/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') ir(-1); else if (e.key === 'ArrowRight') ir(1); };
  const mover = async etapa => { setMovendo(true); await onMove(id, etapa); setMovendo(false); setRev(r => r + 1); };
  const [aviso, setAviso] = useState('');
  const soltar = async () => { setMovendo(true); setAviso(''); try { await call(`${cardUrl(id)}/vinculo`, 'DELETE'); setRev(r => r + 1); onMudou(); } catch (e) { setAviso(e.message); } setMovendo(false); };
  const col = c && coluna(c.status);
  return (
    <Modal title={c?.titulo || 'Card'} onClose={onClose} wide className="kb-modal" onKey={onKey}>
      {!c && <p className={err ? 'warn' : 'ct-hint'} role={err ? 'alert' : undefined}>{err || 'Carregando…'}</p>}
      {c && <div className="ct-view"><div className="ct-body">
        <div className="kb-meta">
          <span><Icone d={col.d} cor={col.cor} /> <b>{col.nome}</b></span><Prioridade p={c.prioridade} />
          <span className="kb-resp"><Avatar nome={c.responsavel} />{c.responsavel || 'Sem responsável'}</span>
          {c.data_vencimento && <span><Icone d={RELOGIO} size={14} /> Vence em {dataBR(c.data_vencimento)}</span>}
          <small>Criado por {doisNomes(c.criado_por_nome)} em {quando(c.created_at)}</small>
        </div>
        {c.origem && <Origem key={c.id} o={c.origem} pode={pode} busy={movendo} onSoltar={soltar} />}
        {aviso && <p className="warn" role="alert">{aviso}</p>}
        {c.tags.length > 0 && <div className="kb-chips">{c.tags.map(t => <Tag key={t} t={t} />)}</div>}
        <section><h4>Descrição</h4>{isEmptyHtml(c.descricao) ? <p className="ct-hint">Sem descrição.</p> : <Texto html={c.descricao} />}</section>
        <FileSections files={c.arquivos} urlOf={arquivoUrl(c.id)} />
        <Historico lista={c.historico} />
      </div></div>}
      <div className="modal-actions">
        <span className="kb-nav"><button type="button" disabled={k < 1} title="Card anterior da etapa (←)" aria-label="Card anterior" onClick={() => ir(-1)}>‹</button><button type="button" disabled={k < 0 || k >= ids.length - 1} title="Próximo card da etapa (→)" aria-label="Próximo card" onClick={() => ir(1)}>›</button></span>
        {pode && c && <label className="kb-mover">Mover para <select value={c.status} disabled={movendo} onChange={e => mover(e.target.value)}>{COLUNAS.map(x => <option key={x.key} value={x.key}>{x.nome}</option>)}</select></label>}
        <button type="button" onClick={onClose}>Fechar</button>
        {pode && <button type="button" className="primary" disabled={!c} onClick={() => onEdit(id)}>Editar</button>}
      </div>
    </Modal>
  );
}

// id vazio = card novo (na etapa `status`, com `responsavel` já escolhido)
export function CardEditor({ id, ...p }) {
  const { card, err } = useCard(id || 0, 0, id ? p.call : novoCard);
  if (!card) return <Modal title="Editar card" onClose={p.onClose} wide className="kb-modal"><p className={err ? 'warn' : 'ct-hint'}>{err || 'Carregando…'}</p></Modal>;
  return <CardForm card={id ? card : null} {...p} />;
}
const novoCard = async () => ({});

function CardForm({ card, quadroId, status, responsavel, pessoas, call, onSaved, onDeleted, onClose }) {
  const [f, setF] = useState(() => (card
    ? { titulo: card.titulo, descricao: card.descricao, prioridade: card.prioridade, data_vencimento: card.data_vencimento, responsavel_id: card.responsavel_id, tags: card.tags }
    : { titulo: '', descricao: '', prioridade: 'Média', data_vencimento: null, responsavel_id: responsavel || null, tags: [] }));
  const [tag, setTag] = useState(''), [rev, setRev] = useState(0), [novos, setNovos] = useState([]), [fora, setFora] = useState(new Set());
  const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [pergunta, setPergunta] = useState('');   // pergunta: '' | 'excluir' | 'sair'
  const mudou = useRef(false), fileIn = useRef(null);
  const set = k => v => { mudou.current = true; setF(x => ({ ...x, [k]: v })); };
  const antigos = card?.arquivos || [], total = antigos.length - fora.size + novos.length;
  const sair = () => (mudou.current || novos.length || fora.size || tag.trim() ? setPergunta('sair') : onClose());   // não perde o que foi digitado por um clique fora

  // Enter ou vírgula adiciona; repetida (sem diferenciar maiúsculas) é ignorada
  const comTag = (texto = tag) => texto.split(/[,;\n]/).map(t => t.replace(/\s+/g, ' ').trim().slice(0, TAG_LETRAS).trim())
    .reduce((l, t) => (!t || l.length >= TAGS_MAX || l.some(x => x.toLowerCase() === t.toLowerCase()) ? l : [...l, t]), f.tags);
  const addTag = () => { const t = comTag(); if (t !== f.tags) set('tags')(t); setTag(''); };

  const ai = {
    ...IA, call, extra: { quadro: quadroId },
    contexto: () => ({ 'Título': f.titulo, 'Descrição': htmlParaTexto(f.descricao), Etapa: coluna(card?.status || status).nome, Prioridade: f.prioridade, Tags: comTag().join(', ') }),
  };
  const iaDesc = useProposta({
    ai, campo: 'card.descricao', valor: () => htmlParaTexto(f.descricao), estado: f.descricao, disabled: !!busy,
    aplicar: t => { set('descricao')(clean(textoParaHtml(t))); setRev(r => r + 1); }, voltar: html => { set('descricao')(html); setRev(r => r + 1); },
  });
  // as tags propostas se somam às que já estão no card
  const iaTags = useProposta({
    ai, campo: 'card.tags', valor: () => comTag().join(', '), estado: { tags: f.tags, tag }, disabled: !!busy || f.tags.length >= TAGS_MAX,
    aplicar: t => { set('tags')(comTag(`${tag},${t}`)); setTag(''); }, voltar: e => { set('tags')(e.tags); setTag(e.tag); },
  });

  const addFiles = lista => {
    const erros = [], ok = []; let n = total, soma = novos.reduce((s, x) => s + x.size, 0);
    for (const a of lista) {
      if (n >= MAX_N) { erros.push(`Cada card aceita no máximo ${MAX_N} anexos.`); break; }
      if (!a.size) erros.push(`“${a.name}” está vazio.`);
      else if (a.size > MAX_ARQ) erros.push(`“${a.name}” passa de 25 MB.`);
      else if (soma + a.size > MAX_ENVIO) erros.push(`“${a.name}” não entrou: envie no máximo 100 MB por vez.`);
      else { ok.push(a); n++; soma += a.size; }
    }
    setNovos(x => [...x, ...ok]); setErr(erros.join(' '));
  };
  const save = async ver => {
    setBusy(ver ? 'ver' : 'salvar'); setErr('');
    try {
      const fd = new FormData(), html = clean(f.descricao);
      fd.append('dados', JSON.stringify({ ...f, descricao: isEmptyHtml(html) ? '' : html, tags: comTag(), ...(card ? { remover: [...fora] } : { status }) }));
      novos.forEach(a => fd.append('arquivos', a, a.name));
      const c = await call(card ? cardUrl(card.id) : `/api/kanban/quadros/${quadroId}/cards`, card ? 'PATCH' : 'POST', fd);
      onSaved(c, { novo: !card, ver });
    } catch (e) { setErr(e.message); setBusy(''); }
  };
  const excluir = async () => { setBusy('excluir'); try { await call(cardUrl(card.id), 'DELETE'); onDeleted(card.id); } catch (e) { setErr(e.message); setBusy(''); setPergunta(''); } };
  const alternar = a => setFora(s => { const n = new Set(s); if (!n.delete(a.id)) n.add(a.id); return n; });
  const lista = card?.responsavel_id && !pessoas.some(p => p.id === card.responsavel_id) ? [...pessoas, { id: card.responsavel_id, nome: `${card.responsavel} (sem acesso ao quadro)` }] : pessoas;

  return (
    <Modal title={card ? 'Editar card' : `Novo card em ${coluna(status).nome}`} onClose={sair} busy={!!busy} wide className="kb-modal">
      {/* sem <form>: Enter num campo não salva o card */}
      <div className="rm-form kb-form" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); addFiles([...e.dataTransfer.files]); } }}>
        <label>Título<AiField ai={ai} campo="card.titulo" autoFocus={!card} maxLength={TITULO_MAX} value={f.titulo} disabled={!!busy} onChange={set('titulo')} placeholder="O que precisa ser feito" /></label>
        <div className="rm-lbl">Descrição<RichText html={f.descricao} rev={rev} action={iaDesc.botao} locked={!!busy} tools={BARRA} label="Descrição" placeholder="Detalhes da demanda, links, quem pediu…" onChange={v => { iaDesc.mexeu(); set('descricao')(v); }} />{iaDesc.painel}</div>
        <div className="rm-cols">
          <label>Responsável<select value={f.responsavel_id ?? ''} disabled={!!busy} onChange={e => set('responsavel_id')(Number(e.target.value) || null)}><option value="">Sem responsável</option>{lista.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label>Prioridade<select value={f.prioridade} disabled={!!busy} onChange={e => set('prioridade')(e.target.value)}>{PRIORIDADES.map(p => <option key={p.nome}>{p.nome}</option>)}</select></label>
          <label>Vencimento<DateField value={f.data_vencimento} disabled={!!busy} onChange={set('data_vencimento')} /></label>
        </div>
        <div className="rm-lbl">
          <label htmlFor="kb-tag">Tags <small>{f.tags.length}/{TAGS_MAX} · Enter ou vírgula para adicionar</small></label>
          {f.tags.length > 0 && <div className="kb-chips">{f.tags.map(t => <Tag key={t} t={t}><button type="button" aria-label={`Remover a tag ${t}`} disabled={!!busy} onClick={() => { iaTags.mexeu(); set('tags')(f.tags.filter(x => x !== t)); }}>×</button></Tag>)}</div>}
          <VoiceField id="kb-tag" action={iaTags.botao} maxLength={TAG_LETRAS} autoComplete="off" placeholder={f.tags.length >= TAGS_MAX ? 'Limite de tags atingido' : 'Nova tag'} value={tag} disabled={!!busy || f.tags.length >= TAGS_MAX} onChange={v => { iaTags.mexeu(); setTag(v); }}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing) { e.preventDefault(); addTag(); } }} onBlur={addTag}>{iaTags.painel}</VoiceField>
        </div>
        <div className="rm-lbl">
          <span>Anexos <small>imagens, textos, PDFs e áudios · até 25 MB cada · {total}/{MAX_N} · arraste para cá</small></span>
          <div className="ct-files">
            {antigos.map(a => <span key={a.id} className={`ct-chip${fora.has(a.id) ? ' off' : ''}`} title={a.nome}>{TIPO_ICON[a.tipo]} <a href={arquivoUrl(card.id)(a)} target="_blank" rel="noopener noreferrer"><em>{a.nome}</em></a><small>{fmtSize(a.tamanho)}</small>
              <button type="button" title={fora.has(a.id) ? 'Manter' : 'Remover ao salvar'} disabled={!!busy} onClick={() => alternar(a)}>{fora.has(a.id) ? '↶' : '×'}</button></span>)}
            {novos.map((a, i) => <span key={a.name + i} className="ct-chip new" title={a.name}>⬆ <em>{a.name}</em><small>{fmtSize(a.size)}</small><button type="button" title="Remover" disabled={!!busy} onClick={() => setNovos(x => x.filter((_, j) => j !== i))}>×</button></span>)}
            <button type="button" className="ct-add" disabled={!!busy} onClick={() => fileIn.current.click()}>＋ Adicionar arquivos</button>
            <input ref={fileIn} type="file" multiple hidden onChange={e => { addFiles([...e.target.files]); e.target.value = ''; }} />
          </div>
        </div>
        {card && <div className="ct-view"><Historico lista={card.historico} /></div>}
      </div>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions">
        {pergunta === 'excluir' && <><span className="msg bad">Excluir este card e os anexos? Não dá para desfazer.</span><button type="button" autoFocus disabled={!!busy} onClick={() => setPergunta('')}>Não</button><button type="button" className="danger" disabled={!!busy} onClick={excluir}>Sim, excluir</button></>}
        {pergunta === 'sair' && <><span className="msg bad">Sair sem salvar as alterações?</span><button type="button" autoFocus onClick={() => setPergunta('')}>Continuar editando</button><button type="button" className="danger" onClick={onClose}>Descartar</button></>}
        {!pergunta && <>
          {card && <button type="button" className="ct-del" disabled={!!busy} onClick={() => setPergunta('excluir')}>Excluir</button>}
          <button type="button" disabled={!!busy} onClick={sair}>Cancelar</button>
          <button type="button" disabled={!!busy || !f.titulo.trim()} onClick={() => save(true)}>{busy === 'ver' ? 'Salvando…' : 'Salvar e ver'}</button>
          <button type="button" className="primary" disabled={!!busy || !f.titulo.trim()} onClick={() => save(false)}>{busy === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
        </>}
      </div>
    </Modal>
  );
}
