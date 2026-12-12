'use client';
// Imagem anexada aberta no meio da tela, com setas quando há mais de uma. Usado no Roadmap e no conteúdo dos blocos.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fmtSize } from '@/lib/rich';

// clique simples abre aqui; Ctrl, Shift, Cmd ou botão do meio continuam abrindo o link em nova aba
export const openHere = fn => e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); fn(); };

// files: arquivos de imagem · id: o que está aberto · urlOf(arquivo, '?dl=1' | undefined) → endereço
export default function ImageViewer({ files, id, urlOf, onSelect, onClose }) {
  const box = useRef(null), [falhou, setFalhou] = useState(null), k = files.findIndex(f => f.id === id), f = files[k];
  useEffect(() => { const antes = document.activeElement; box.current?.focus(); return () => antes?.focus?.(); }, []);
  if (!f) return null;
  const ir = d => onSelect(files[(k + d + files.length) % files.length].id), varias = files.length > 1;
  const tecla = e => {
    e.stopPropagation();
    if (e.key === 'Escape') onClose();
    else if (varias && e.key === 'ArrowLeft') ir(-1);
    else if (varias && e.key === 'ArrowRight') ir(1);
  };
  return createPortal(
    <div className="modal-bg ui iv-bg" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} className="modal iv" role="dialog" aria-modal="true" aria-label={f.nome} onKeyDown={tecla}>
        <div className="iv-h">
          <b title={f.nome}>{f.nome}</b><small>{fmtSize(f.tamanho)}{varias && ` · ${k + 1} de ${files.length}`}</small>
          <a className="ct-btn" href={urlOf(f)} target="_blank" rel="noopener noreferrer">Nova aba</a>
          <a className="ct-btn" href={urlOf(f, '?dl=1')}>Baixar</a>
          <button type="button" className="ct-x" title="Fechar" onClick={onClose}>×</button>
        </div>
        <div className="iv-img">
          {falhou === f.id ? <p>O navegador não consegue mostrar esta imagem. Use Baixar.</p> : <img key={f.id} src={urlOf(f)} alt={f.nome} onError={() => setFalhou(f.id)} />}
          {varias && <><button type="button" className="iv-nav" title="Imagem anterior" onClick={() => ir(-1)}>‹</button><button type="button" className="iv-nav next" title="Próxima imagem" onClick={() => ir(1)}>›</button></>}
        </div>
      </div>
    </div>, document.body);
}
