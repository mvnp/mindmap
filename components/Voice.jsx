'use client';
// Entrada de voz (ditado) para inputs, textareas e o bloco de notas, com a Web Speech API do navegador (Chrome, Edge e Safari).
// O áudio é transcrito pelo serviço do próprio navegador; nada passa pelo nosso servidor.
import { useCallback, useEffect, useRef, useState } from 'react';

let active = null;   // um microfone por vez: ligar um desliga o outro
const ERR = {
  'not-allowed': 'Microfone bloqueado: libere o acesso no cadeado da barra de endereço.', 'service-not-allowed': 'O navegador bloqueou o ditado.',
  'audio-capture': 'Nenhum microfone encontrado.', network: 'O ditado precisa de internet.',
};

export function useDictation() {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const rec = useRef(null);
  // stop() ainda entrega o final da frase; cancel() descarta (o usuário começou a digitar, o campo sumiu…)
  const stop = useCallback(() => rec.current?.stop(), []);
  const cancel = useCallback(() => { const r = rec.current; if (!r) return; rec.current = null; r.onresult = null; r.abort(); setOn(false); }, []);
  useEffect(() => cancel, [cancel]);

  // onResult(final, parcial): textos acumulados desde que o microfone foi ligado
  const start = onResult => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return setErr('Este navegador não tem entrada de voz. Use o Chrome, o Edge ou o Safari.');
    active?.();
    const r = new SR();
    r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let fin = '', part = '';
      for (const x of e.results) { if (x.isFinal) fin += `${x[0].transcript.trim()} `; else part += x[0].transcript; }
      onResult(fin.trim(), part.trim());
    };
    r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') setErr(ERR[e.error] || 'O ditado falhou. Tente de novo.'); };
    r.onend = () => { if (rec.current === r) { rec.current = null; setOn(false); } if (active === cancelThis) active = null; };
    const cancelThis = () => { if (rec.current === r) r.stop(); };
    rec.current = r; active = cancelThis;
    setErr('');
    try { r.start(); setOn(true); } catch { rec.current = null; setErr('Não foi possível ligar o microfone.'); }
  };
  return { on, err, start, stop, cancel };
}

// junta o ditado ao texto: espaço quando falta e maiúscula em começo de frase
export function glue(before, said, after = '') {
  if (!said) return before + after;
  const cap = !before.trim() || /[.!?]\s*$|\n\s*$/.test(before);
  const t = cap ? said[0].toUpperCase() + said.slice(1) : said;
  return `${before}${before && !/\s$/.test(before) ? ' ' : ''}${t}${after && !/^[\s.,;:!?]/.test(after) ? ' ' : ''}${after}`;
}

export function MicButton({ d, onClick, disabled, label = 'Falar' }) {
  return (
    <button type="button" className={`mic${d.on ? ' on' : ''}${d.err ? ' bad' : ''}`} disabled={disabled} aria-pressed={d.on}
      title={d.err || (d.on ? 'Ouvindo… clique para parar' : `${label} (entrada de voz)`)} aria-label={d.on ? 'Parar de ouvir' : label}
      onMouseDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); onClick(); }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
      </svg>
    </button>
  );
}

// action = outro botão ao lado do microfone; children = o que aparece embaixo do campo
// onKeyDown que trata a tecla (preventDefault) e onBlur podem esvaziar o campo, como nas tags: o ditado para, senão traria o texto de volta
// input/textarea com microfone. onChange recebe o TEXTO (não o evento). `multiline` = textarea
export function VoiceField({ multiline, value, onChange, maxLength, disabled, className = '', fieldRef, action, children, onKeyDown, onBlur, ...rest }) {
  const el = useRef(null), d = useDictation();
  const cb = useRef(onChange); useEffect(() => { cb.current = onChange; });
  const toggle = () => {
    if (d.on) return d.stop();
    const t = el.current, v = String(value ?? ''), here = document.activeElement === t;
    const s = here ? t.selectionStart ?? v.length : v.length, e = here ? t.selectionEnd ?? s : v.length;
    const before = v.slice(0, s), after = v.slice(e);
    d.start((fin, part) => cb.current(glue(before, [fin, part].filter(Boolean).join(' '), after).slice(0, maxLength ?? Infinity)));
  };
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <span className={`vf${multiline ? ' multi' : ''}${d.on ? ' on' : ''}${action ? ' two' : ''}`}>
      <Tag {...rest} ref={n => { el.current = n; if (fieldRef) fieldRef.current = n; }} className={className} value={value ?? ''} maxLength={maxLength} disabled={disabled}
        onChange={e => { d.cancel(); onChange(e.target.value); }}
        onKeyDown={onKeyDown && (e => { onKeyDown(e); if (e.defaultPrevented) d.cancel(); })} onBlur={onBlur && (e => { d.cancel(); onBlur(e); })} />
      <MicButton d={d} onClick={toggle} disabled={disabled} />
      {action}
      {d.err && <em className="vf-err">{d.err}</em>}
      {children}
    </span>
  );
}
