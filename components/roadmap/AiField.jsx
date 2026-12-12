'use client';
// Campo com microfone e IA (✦): a IA pesquisa e propõe um texto melhor, que só entra no campo se o usuário aceitar.
import { useEffect, useRef, useState } from 'react';
import { VoiceField } from '../Voice';

// ai: { call, extra: { projeto?, apiKey?, model?, effort? }, contexto: { rótulo: texto } } · campo: chave de lib/roadmap-sugestao.js
export default function AiField({ ai, campo, value, onChange, disabled, ...rest }) {
  const [busy, setBusy] = useState(false), [p, setP] = useState(null), [err, setErr] = useState('');
  const [antes, setAntes] = useState(null);     // texto de antes da proposta aceita, para desfazer
  const ac = useRef(null), recusadas = useRef([]);
  useEffect(() => () => ac.current?.abort(), []);

  const ask = async () => {
    if (busy) return ac.current?.abort();
    if (p) recusadas.current.push(p.proposta);
    const c = new AbortController(); ac.current = c;
    setBusy(true); setErr(''); setP(null); setAntes(null);
    try { setP(await ai.call('/api/roadmap/sugerir', 'POST', { ...ai.extra, contexto: ai.contexto, campo, valor: value ?? '', evitar: recusadas.current }, { signal: c.signal })); }
    catch (e) { if (!c.signal.aborted) setErr(e.message); }
    setBusy(false);
  };
  const usar = () => { setAntes(value ?? ''); onChange(p.proposta); setP(null); recusadas.current = []; };
  const on = fn => e => { e.preventDefault(); fn(); };   // está dentro de um <label>: o clique não pode ir para o campo

  const button = (
    <button type="button" className={`mic ia${busy ? ' on' : ''}`} disabled={disabled} aria-busy={busy} onMouseDown={e => e.preventDefault()} onClick={on(ask)}
      title={busy ? 'Pesquisando… clique para cancelar' : 'A IA pesquisa e propõe algo melhor'} aria-label={busy ? 'Cancelar a pesquisa da IA' : 'Propor com IA'}>✦</button>
  );
  return (
    <VoiceField {...rest} value={value} disabled={disabled} onChange={v => { setAntes(null); onChange(v); }} action={button}>
      {busy && <span className="ia-info" role="status">Pesquisando e escrevendo uma proposta…</span>}
      {err && <em className="vf-err" role="alert">{err}</em>}
      {antes !== null && <span className="ia-info">Proposta aplicada. <button type="button" onClick={on(() => { onChange(antes); setAntes(null); })}>Voltar ao meu texto</button></span>}
      {p && (
        <span className="ia-box" role="group" aria-label="Proposta da IA" onClick={e => { if (!e.target.closest('a, button')) e.preventDefault(); }}>
          <span className="ia-txt">{p.proposta}</span>
          {p.motivo && <small>{p.motivo}</small>}
          {p.fontes.length > 0 && <small className="ia-src">Fontes: {p.fontes.map(f => <a key={f.url} href={f.url} title={f.titulo} target="_blank" rel="noopener noreferrer">{new URL(f.url).hostname.replace(/^www\./, '')}</a>)}</small>}
          {!p.pesquisou && <small>Proposta feita sem pesquisa na web.</small>}
          <span className="ia-acts">
            <button type="button" className="go" disabled={disabled} onClick={on(usar)}>Usar</button>
            <button type="button" disabled={disabled} onClick={on(ask)}>Outra proposta</button>
            <button type="button" onClick={on(() => setP(null))}>Descartar</button>
          </span>
        </span>
      )}
    </VoiceField>
  );
}
