'use client';
// Campo com microfone e IA (✦): a IA propõe um texto melhor, que só entra no campo se o usuário aceitar. Usado no Roadmap e no Kanban.
import { useEffect, useRef, useState } from 'react';
import { VoiceField } from '../Voice';

// o ✦ de qualquer campo. ai: { call, url?, extra: { projeto?, apiKey?, model?, effort? }, contexto: { rótulo: texto } ou função, semPesquisa? }
// campo: chave de lib/roadmap-sugestao.js ou lib/kanban-sugestao.js · valor: texto que vai para a IA (ou função)
// aplicar(proposta) põe no campo · estado e voltar(estado): para desfazer · devolve o botão, o painel da proposta e mexeu(), para chamar quando o usuário edita
export function useProposta({ ai, campo, valor, estado, aplicar, voltar, disabled }) {
  const [busy, setBusy] = useState(false), [p, setP] = useState(null), [err, setErr] = useState('');
  const [antes, setAntes] = useState(null);     // { v: o campo antes da proposta aceita }
  const ac = useRef(null), recusadas = useRef([]);
  useEffect(() => () => ac.current?.abort(), []);
  const ler = x => (typeof x === 'function' ? x() : x);

  const ask = async () => {
    if (busy) return ac.current?.abort();
    if (p) recusadas.current.push(p.proposta);
    const c = new AbortController(); ac.current = c;
    setBusy(true); setErr(''); setP(null); setAntes(null);
    try { setP(await ai.call(ai.url || '/api/roadmap/sugerir', 'POST', { ...ai.extra, contexto: ler(ai.contexto), campo, valor: ler(valor) ?? '', evitar: recusadas.current }, { signal: c.signal })); }
    catch (e) { if (!c.signal.aborted) setErr(e.message); }
    setBusy(false);
  };
  const usar = () => { setAntes({ v: estado }); aplicar(p.proposta); setP(null); recusadas.current = []; };
  const on = fn => e => { e.preventDefault(); fn(); };   // pode estar dentro de um <label>: o clique não pode ir para o campo

  const botao = (
    <button type="button" className={`mic ia${busy ? ' on' : ''}`} disabled={disabled} aria-busy={busy} onMouseDown={e => e.preventDefault()} onClick={on(ask)}
      title={busy ? `${ai.semPesquisa ? 'Escrevendo' : 'Pesquisando'}… clique para cancelar` : ai.semPesquisa ? 'A IA lê o que você escreveu e propõe algo melhor' : 'A IA pesquisa e propõe algo melhor'} aria-label={busy ? 'Cancelar o pedido à IA' : 'Propor com IA'}>✦</button>
  );
  const painel = (
    <>
      {busy && <span className="ia-info" role="status">{ai.semPesquisa ? 'Escrevendo uma proposta…' : 'Pesquisando e escrevendo uma proposta…'}</span>}
      {err && <em className="vf-err" role="alert">{err}</em>}
      {antes && <span className="ia-info">Proposta aplicada. <button type="button" disabled={disabled} onClick={on(() => { voltar(antes.v); setAntes(null); })}>Voltar ao meu texto</button></span>}
      {p && (
        <span className="ia-box" role="group" aria-label="Proposta da IA" onClick={e => { if (!e.target.closest('a, button')) e.preventDefault(); }}>
          <span className="ia-txt">{p.proposta}</span>
          {p.motivo && <small>{p.motivo}</small>}
          {p.fontes.length > 0 && <small className="ia-src">Fontes: {p.fontes.map(f => <a key={f.url} href={f.url} title={f.titulo} target="_blank" rel="noopener noreferrer">{new URL(f.url).hostname.replace(/^www\./, '')}</a>)}</small>}
          {p.pesquisou === false && <small>Proposta feita sem pesquisa na web.</small>}
          <span className="ia-acts">
            <button type="button" className="go" disabled={disabled} onClick={on(usar)}>Usar</button>
            <button type="button" disabled={disabled} onClick={on(ask)}>Outra proposta</button>
            <button type="button" onClick={on(() => setP(null))}>Descartar</button>
          </span>
        </span>
      )}
    </>
  );
  return { botao, painel, mexeu: () => setAntes(null) };
}

export default function AiField({ ai, campo, value, onChange, disabled, ...rest }) {
  const ia = useProposta({ ai, campo, valor: value, estado: value ?? '', aplicar: onChange, voltar: onChange, disabled });
  return <VoiceField {...rest} value={value} disabled={disabled} onChange={v => { ia.mexeu(); onChange(v); }} action={ia.botao}>{ia.painel}</VoiceField>;
}
