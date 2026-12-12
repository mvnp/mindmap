'use client';
import { useState } from 'react';
import { Modal } from './Modals';
import AiField from './AiField';

const GRUPOS = { marketing: 'Marketing', engajamento: 'Engajamento', fidelizacao: 'Fidelização' };
const faixa = n => (n == null ? 'none' : n >= 8 ? 'alta' : n >= 5 ? 'media' : 'baixa');
const nota = n => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
export const Nota = ({ n }) => <b className={`rm-nota ${faixa(n)}`} title={n == null ? 'Sem avaliação' : `Nota ${nota(n)} de 10`}>{nota(n)}</b>;

export const AVALIAR = 'Avalie este roteiro em todas as diretivas do projeto.';

// painel ao lado do bloco de notas: nota geral + ranking das diretivas, com nota, explicação e sugestão
export function DirectivesPanel({ item, diretivas, busy, vazio, ask, onEdit }) {
  const [ordem, setOrdem] = useState('peso');
  const by = new Map(item.avaliacoes.map(a => [a.diretiva_id, a]));
  const list = diretivas.map((d, i) => ({ ...d, i, av: by.get(d.id) }));   // já vem do maior para o menor peso
  if (ordem === 'nota') list.sort((a, b) => (a.av?.nota ?? 11) - (b.av?.nota ?? 11) || a.i - b.i);   // sem nota vai para o fim
  const medias = Object.entries(GRUPOS).map(([g, nome]) => {
    const l = list.filter(d => d.grupo === g && d.av), p = l.reduce((t, d) => t + d.peso, 0);
    return { g, nome, m: p ? l.reduce((t, d) => t + d.av.nota * d.peso, 0) / p : null };
  });
  const n = item.avaliacoes.length;
  return (
    <aside className="rm-dir" aria-label="Diretivas e notas">
      <div className="rm-geral">
        <div className={`rm-big ${faixa(item.nota)}`}><b>{nota(item.nota)}</b><small>de 10</small></div>
        <div className="rm-medias">
          {medias.map(x => <div key={x.g}><span>{x.nome}</span><i><em className={faixa(x.m)} style={{ width: `${(x.m ?? 0) * 10}%` }} /></i><b>{nota(x.m)}</b></div>)}
        </div>
      </div>
      {item.desatualizada && <p className="rm-stale">O texto mudou depois da avaliação. <button disabled={busy || vazio} onClick={() => ask(AVALIAR)}>✦ Reavaliar</button></p>}
      {!n && <p className="rm-stale off">Ainda sem avaliação.{!vazio && <button disabled={busy} onClick={() => ask(AVALIAR)}>✦ Avaliar agora</button>}</p>}
      {n > 0 && n < diretivas.length && <p className="rm-stale off">{n} de {diretivas.length} diretivas avaliadas.</p>}
      <div className="rm-dir-h"><span>Ordem</span>
        <button className={ordem === 'peso' ? 'on' : ''} aria-pressed={ordem === 'peso'} onClick={() => setOrdem('peso')}>Importância</button>
        <button className={ordem === 'nota' ? 'on' : ''} aria-pressed={ordem === 'nota'} onClick={() => setOrdem('nota')}>Pior nota</button>
        <button className="ed" title="Editar as diretivas do projeto" onClick={onEdit}>⚙ Diretivas</button>
      </div>
      <ol>
        {list.map(d => (
          <li key={d.id}>
            <div className="rm-d-h"><span><strong>{d.nome}</strong><small>{GRUPOS[d.grupo]} · peso {d.peso}</small></span><Nota n={d.av?.nota} /></div>
            <p className={d.av ? '' : 'req'}>{d.av?.justificativa || d.descricao}</p>
            {d.av?.sugestao && (
              <p className="sug">{d.av.sugestao}
                <button disabled={busy} title="Pede à IA para aplicar esta sugestão no roteiro" onClick={() => ask(`Melhore o roteiro na diretiva "${d.nome}" aplicando a sugestão da avaliação, sem piorar as outras, e reavalie.`)}>✦ Aplicar</button>
              </p>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}

export function DirectivesModal({ projeto, call, onChanged, onClose }) {
  const [list, setList] = useState(() => projeto.diretivas.map(d => ({ ...d, k: d.id })));
  const [gone, setGone] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (k, p) => setList(l => l.map(d => (d.k === k ? { ...d, ...p } : d)));
  const remove = d => { setList(l => l.filter(x => x.k !== d.k)); if (d.id) setGone(g => [...g, d.id]); };
  const save = async () => {
    setBusy(true); setErr('');
    try { await call(`/api/roadmap/projetos/${projeto.id}/diretivas`, 'PUT', { salvar: list.map(({ k, ...d }) => d), remover: gone }); await onChanged(); onClose(); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const ai = d => ({ call, extra: { projeto: projeto.id }, contexto: { 'Nome da diretiva': d.nome, 'Critério da diretiva': d.descricao, Grupo: GRUPOS[d.grupo], 'Outras diretivas do projeto': list.filter(x => x.k !== d.k).map(x => x.nome).join(', ') } });
  return (
    <Modal title={`Diretivas de “${projeto.nome}”`} onClose={onClose} busy={busy} wide className="tall">
      <p className="ct-hint">Valem para todos os roadmaps do projeto. O peso (1 a 5) define a posição no ranking e quanto a diretiva conta na nota geral. Mudar o nome ou a descrição apaga as notas antigas daquela diretiva.</p>
      <div className="rm-dlist rm-form">
        {list.map(d => (
          <div key={d.k} className="rm-dedit">
            <AiField ai={ai(d)} campo="diretiva.nome" value={d.nome} maxLength={80} placeholder="Nome da diretiva" aria-label="Nome" onChange={v => set(d.k, { nome: v })} />
            <select value={d.grupo} aria-label="Grupo" onChange={e => set(d.k, { grupo: e.target.value })}>{Object.entries(GRUPOS).map(([g, n]) => <option key={g} value={g}>{n}</option>)}</select>
            <select value={d.peso} aria-label="Peso" onChange={e => set(d.k, { peso: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>Peso {n}</option>)}</select>
            <button type="button" className="ct-x" title="Remover diretiva" onClick={() => remove(d)}>×</button>
            <AiField ai={ai(d)} campo="diretiva.descricao" multiline rows={2} value={d.descricao} maxLength={500} placeholder="O que precisa acontecer para merecer 10?" aria-label="Descrição" onChange={v => set(d.k, { descricao: v })} />
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" onClick={() => setList(l => [{ k: `n${Date.now()}`, grupo: 'marketing', nome: '', descricao: '', peso: 3 }, ...l])}>＋ Diretiva</button>
        <span className="msg bad">{err}</span>
        <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
        <button type="button" className="primary" disabled={busy} onClick={save}>Salvar</button>
      </div>
    </Modal>
  );
}
