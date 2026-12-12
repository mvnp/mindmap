'use client';
// "Enviar para o Kanban", usado no Mindmap (tópico) e no Roadmap (roteiro): janela de envio, selo com a etapa e leitura dos vínculos.
import { useCallback, useEffect, useRef, useState } from 'react';
import { COLUNAS, coluna } from '@/lib/kanban-core';
import { call } from '../api';
import './envio.css';

export const KanbanIcone = ({ size = 14 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z" /></svg>;
const cardHref = l => `/kanban?q=${l.quadro.uuid}&card=${l.card_id}`;
const ultimo = { ler: () => { try { return Number(localStorage.getItem('mm:kb:envio')) || 0; } catch { return 0; } }, gravar: id => { try { localStorage.setItem('mm:kb:envio', id); } catch {} } };

// vínculos por origem: { [node_id ou item_id]: [vínculo] }. ativo = a pessoa tem acesso ao Kanban. Relê ao voltar para a aba: a etapa pode ter mudado no Kanban
export function useVinculos(chave, query = '', ativo = true) {
  const [mapa, setMapa] = useState({});
  const reler = useCallback(() => ativo && call(`/api/kanban/vinculos${query}`).then(l => setMapa(Object.groupBy(l, x => x[chave])), () => {}), [chave, query, ativo]);
  useEffect(() => {
    setMapa({}); reler();
    const volta = () => { if (document.visibilityState === 'visible') reler(); };
    const pagina = e => { if (e.persisted) reler(); };   // botão Voltar do navegador, com a página guardada em memória
    document.addEventListener('visibilitychange', volta); window.addEventListener('pageshow', pagina);
    return () => { document.removeEventListener('visibilitychange', volta); window.removeEventListener('pageshow', pagina); };
  }, [reler]);
  return [mapa, reler];
}

// selo com a cor da etapa (a do primeiro quadro). Com onClick é um botão; sem, só um rótulo
export function SeloKanban({ links, comNome, className = '', ...resto }) {
  if (!links?.length) return null;
  const c = coluna(links[0].status), dica = `No Kanban: ${links.map(l => `${l.quadro.nome} (${coluna(l.status).nome})`).join(', ')}`, Tag = resto.onClick ? 'button' : 'span';
  return <Tag type={resto.onClick && 'button'} className={`kb-selo ${className}`} style={{ '--c': c.cor }} title={dica} aria-label={resto.onClick && dica} {...resto}><KanbanIcone size={12} />{comNome && c.nome}{links.length > 1 && <small>{links.length}</small>}</Tag>;
}

// origem: { tipo: 'mapa', projeto, no } ou { tipo: 'roadmap', item } · opcoes: [[campo, rótulo]], começam marcadas
// links: vínculos que já existem · soVer: leitor do mapa, só consulta · antes(): grava o que está pendente, para o servidor ler o texto atual
// onMudou(): relê os vínculos
export default function EnviarKanban({ origem, oque, nome, opcoes, links = [], soVer, antes, onMudou, onClose }) {
  const [quadros, setQuadros] = useState(null), [quadro, setQuadro] = useState(''), [novo, setNovo] = useState('Minhas demandas'), [status, setStatus] = useState('backlog');
  const [marcadas, setMarcadas] = useState(() => Object.fromEntries(opcoes.map(([k]) => [k, true])));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [feito, setFeito] = useState(null);
  const box = useRef(null), jaEm = new Set(links.map(l => l.quadro.id)), inicial = useRef(jaEm);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    let off = false;
    if (!soVer) call('/api/kanban').then(l => {
      if (off) return;
      const pode = l.filter(q => q.papel !== 'viewer'), livres = pode.filter(q => !inicial.current.has(q.id));
      setQuadros(pode); setQuadro(String((livres.find(q => q.id === ultimo.ler()) || livres[0])?.id ?? 'novo'));
    }, e => !off && setErr(e.message));
    return () => { off = true; };
  }, [soVer]);

  const roda = async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const enviar = e => {
    e.preventDefault();
    roda(async () => {
      await antes?.();
      let id = Number(quadro);
      if (quadro === 'novo') {   // se o envio falhar depois daqui, o quadro criado já fica escolhido
        const q = await call('/api/kanban/quadros', 'POST', { nome: novo });
        id = q.id; setQuadros(l => [...l, q]); setQuadro(String(id));
      }
      const l = await call('/api/kanban/vinculos', 'POST', { ...origem, ...marcadas, quadro: id, status });
      ultimo.gravar(id); setFeito(l); await onMudou();
    });
  };
  const soltar = l => roda(async () => { await call(`/api/kanban/cards/${l.card_id}/vinculo`, 'DELETE'); if (feito?.card_id === l.card_id) setFeito(null); await onMudou(); });

  return (
    <div className="modal-bg ui" onPointerDown={e => e.target === e.currentTarget && !busy && onClose()}>
      <form ref={box} tabIndex={-1} className="modal proj-modal kb-envio" role="dialog" aria-modal="true" aria-label={soVer ? 'No Kanban' : 'Enviar para o Kanban'} onSubmit={enviar}
        onKeyDown={e => { if (e.key === 'Escape' && !busy) onClose(); e.stopPropagation(); }}>
        <h3>{soVer ? 'No Kanban' : feito ? 'Enviado para o Kanban ✓' : 'Enviar para o Kanban'}</h3>
        <p className="kb-oque">{oque}: <b>{nome}</b></p>
        {links.length > 0 && <ul className="kb-vinc" aria-label="Cards vinculados">{links.map(l => (
          <li key={l.card_id} style={{ '--c': coluna(l.status).cor }}><span title={l.titulo}><b>{l.quadro.nome}</b> <small>{coluna(l.status).nome}</small></span>
            <a href={cardHref(l)}>Abrir card</a>
            {l.quadro.papel !== 'viewer' && !soVer && <button type="button" disabled={busy} title="O card e a origem continuam, sem ligação entre eles" onClick={() => soltar(l)}>Desvincular</button>}</li>
        ))}</ul>}
        {!soVer && !feito && quadros && <>
          <label>Quadro<select value={quadro} disabled={busy} onChange={e => setQuadro(e.target.value)}>
            {quadros.map(q => <option key={q.id} value={q.id} disabled={jaEm.has(q.id)}>{q.nome}{q.dono ? ` (de ${q.dono})` : ''}{jaEm.has(q.id) ? ': já enviado' : ''}</option>)}
            <option value="novo">＋ Criar um quadro</option>
          </select></label>
          {quadro === 'novo' && <label>Nome do quadro<input maxLength={120} value={novo} disabled={busy} onChange={e => setNovo(e.target.value)} /></label>}
          <label>Etapa<select value={status} disabled={busy} onChange={e => setStatus(e.target.value)}>{COLUNAS.map(c => <option key={c.key} value={c.key}>{c.nome}</option>)}</select></label>
          {opcoes.map(([k, rotulo]) => <label key={k} className="kb-op"><input type="checkbox" checked={marcadas[k]} disabled={busy} onChange={e => setMarcadas(m => ({ ...m, [k]: e.target.checked }))} />{rotulo}</label>)}
          <p className="kb-nota">O texto é copiado para o card. Depois, editar um não muda o outro. O vínculo mostra aqui a etapa do card e leva de um ao outro.</p>
        </>}
        {err && <p className="warn" role="alert">{err}</p>}
        <div className="modal-actions">
          <button type="button" disabled={busy} onClick={onClose}>{feito || soVer ? 'Fechar' : 'Cancelar'}</button>
          {!feito && !soVer && <button className="primary" disabled={busy || !quadros || jaEm.has(Number(quadro)) || (quadro === 'novo' && !novo.trim())}>{busy ? 'Enviando…' : 'Enviar'}</button>}
        </div>
      </form>
    </div>
  );
}
