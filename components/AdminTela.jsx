'use client';
// Base das telas do master (Usuários e Saldo de IA): tela cheia, presa ao <body>, para abrir igual no Mindmap, no Roadmap e no Kanban.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const pare = e => e.stopPropagation();   // os eventos do React sobem pelo portal até o mapa

// cabecalho: o que vai depois do título · dialogo: há uma <Janela> aberta (o Esc é dela)
export default function AdminTela({ titulo, cabecalho, erro, dialogo, onClose, children }) {
  const tela = useRef(null);
  useEffect(() => { tela.current?.focus(); }, []);
  useEffect(() => {   // com o foco fora do painel, nenhuma tecla chega à página de baixo (Delete apagaria um bloco do mapa)
    const k = e => { if (tela.current?.contains(e.target)) return; e.stopPropagation(); if (e.key === 'Escape' && !dialogo) onClose(); };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [dialogo, onClose]);
  return createPortal(
    <div ref={tela} tabIndex={-1} className="dbv usr ui" role="dialog" aria-modal="true" aria-label={titulo} onPointerDown={pare} onPointerMove={pare} onPointerUp={pare} onClick={pare} onDoubleClick={pare} onContextMenu={pare} onWheel={pare} onPaste={pare} onCopy={pare}
      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
      <header className="dbv-h"><b>{titulo}</b>{cabecalho}<button type="button" className="dbv-close" onClick={onClose}>Fechar</button></header>
      {erro && <p className="dbv-err" role="alert">{erro}</p>}
      {children}
    </div>, document.body);
}

// prende uma <Janela> ao <body>: nada do que acontece nela chega à página de baixo, nem as teclas quando o foco está fora dela
export function Solta({ onEsc, children }) {
  const caixa = useRef(null), sair = useRef(null); sair.current = onEsc;
  useEffect(() => {
    const k = e => { if (caixa.current?.contains(e.target)) return; e.stopPropagation(); if (e.key === 'Escape') sair.current(); };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, []);
  return createPortal(<div ref={caixa} onPointerDown={pare} onPointerMove={pare} onPointerUp={pare} onClick={pare} onDoubleClick={pare} onContextMenu={pare} onWheel={pare} onPaste={pare} onCopy={pare} onKeyDown={pare}>{children}</div>, document.body);
}

export function Janela({ titulo, busy, onClose, onSubmit, children }) {
  const box = useRef(null), Tag = onSubmit ? 'form' : 'div';
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus(); }, []);
  return (
    <div className="modal-bg ui dbv-modal" onPointerDown={e => e.target === e.currentTarget && !busy && !onSubmit && onClose()}>
      <Tag ref={box} tabIndex={-1} className="modal usr-modal" role="dialog" aria-modal="true" aria-label={titulo} onSubmit={onSubmit}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); if (!busy) onClose(); } }}>
        <h3>{titulo}</h3>{children}
      </Tag>
    </div>
  );
}
