'use client';
// Editor de texto formatado com ditado, e a exibição só para leitura. Usado no roteiro (Roadmap) e na descrição dos cards (Kanban).
import { useEffect, useRef, useState } from 'react';
import { clean, isEmptyHtml } from '@/lib/rich';
import { RICH_TOOLS, richExec, pastePlain } from './ContentModal';
import { MicButton, useDictation } from './Voice';

export const RICH_FULL = [
  ['undo', 'Desfazer (Ctrl+Z)', '↶'], ['redo', 'Refazer (Ctrl+Y)', '↷'], ['h2', 'Título', <b key="h2">T</b>],
  ...RICH_TOOLS.slice(0, -1), ['quote', 'Citação', '❝'], RICH_TOOLS.at(-1),
];

// action: outro botão; com ele, o microfone também sai da barra e os dois ficam no canto do texto, como nos outros campos
// rev: muda quando o texto vem de fora · tools: botões da barra ([comando, título, ícone])
export default function RichText({ html, rev, onChange, locked, label, placeholder, tools = RICH_FULL, action }) {
  const ed = useRef(null), d = useDictation();
  const [heard, setHeard] = useState('');
  const { cancel } = d;
  const htmlRef = useRef(html); useEffect(() => { htmlRef.current = html; });
  // enquanto se digita, quem manda é o DOM do editor; ele só é refeito quando o texto vem de fora (rev: outro roadmap, IA, desfazer)
  useEffect(() => {
    const el = ed.current, sel = getSelection(); if (!el) return;
    el.innerHTML = clean(htmlRef.current);
    if (el.contains(sel.anchorNode)) sel.removeAllRanges();   // o cursor sobraria no começo: sem ele, o ditado entra no fim
  }, [rev]);
  useEffect(() => { if (locked) cancel(); }, [locked, cancel]);

  const talk = () => {
    if (d.on) return d.stop();
    const el = ed.current, sel = getSelection();
    if (!el.contains(sel.anchorNode)) {   // sem cursor no texto: dita no fim
      el.focus();
      let n = el; while (n.lastChild) n = n.lastChild;   // dentro do último texto, para saber se falta espaço
      const r = document.createRange(); r.selectNodeContents(n.nodeType === 3 ? n : el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
    }
    let done = 0; setHeard('');
    d.start((fin, part) => {   // só o que já está confirmado entra no texto; o parcial aparece na barra
      setHeard(part);
      const novo = fin.slice(done).trim(); if (!novo) return;
      done = fin.length; el.focus();
      const s = getSelection(), prev = s.anchorNode?.nodeType === 3 ? s.anchorNode.data.slice(0, s.anchorOffset) : '';
      const t = !prev.trim() || /[.!?]\s*$/.test(prev) ? novo[0].toUpperCase() + novo.slice(1) : novo;
      document.execCommand('insertText', false, `${prev && !/\s$/.test(prev) ? ' ' : ''}${t}`);
    });
  };
  const onInput = e => {
    const el = e.currentTarget;
    if (isEmptyHtml(el.innerHTML)) { if (!el.querySelector('li, h2, h3, blockquote, pre')) el.innerHTML = ''; onChange(''); }   // apagou tudo: volta o texto de exemplo
    else onChange(el.innerHTML);
  };
  const mic = <MicButton d={d} onClick={talk} disabled={locked} label="Ditar no texto" />;
  const editor = (
    <div ref={ed} className="ct-rich" contentEditable={!locked} suppressContentEditableWarning spellCheck role="textbox" aria-multiline="true" aria-label={label}
      data-ph={placeholder} onInput={onInput} onPaste={pastePlain} />
  );
  return (
    <div className="rm-rich">
      <div className="ct-tools">
        {tools.map(([cmd, tt, ic]) => <button key={cmd} type="button" title={tt} aria-label={tt} disabled={locked} onMouseDown={e => e.preventDefault()} onClick={() => richExec(ed.current, cmd)}>{ic}</button>)}
        {!action && mic}
        {d.on && <span className="rm-heard">{heard || 'Ouvindo…'}</span>}
        {d.err && <span className="rm-heard bad">{d.err}</span>}
      </div>
      {action ? <div className="vf two">{editor}{mic}{action}</div> : editor}
    </div>
  );
}

// texto formatado só para leitura. A higienização precisa do navegador (no servidor clean() devolve vazio), então entra depois de montar
export function Texto({ html }) {
  const [limpo, setLimpo] = useState('');
  useEffect(() => setLimpo(clean(html)), [html]);
  return <div className="ct-text" dangerouslySetInnerHTML={{ __html: limpo }} />;
}
