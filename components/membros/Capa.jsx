'use client';
// Escolha de uma imagem, com prévia na proporção em que vai aparecer. nova: undefined (a salva) | null (tirar) | File | { reusar: id da imagem de outro item }
import { useEffect, useRef, useState } from 'react';
import { arquivo } from './Pecas';

const ACEITA_IMG = 'image/png,image/jpeg,image/webp,image/avif,image/gif';
export default function Capa({ titulo, dica, prop, salva, nova, disabled, onChange }) {
  const entrada = useRef(null), [previa, setPrevia] = useState('');
  useEffect(() => { if (!(nova instanceof File)) return setPrevia(''); const u = URL.createObjectURL(nova); setPrevia(u); return () => URL.revokeObjectURL(u); }, [nova]);
  const src = nova === null ? '' : nova?.reusar ? arquivo(nova.reusar) : previa || (salva && arquivo(salva.id));
  return (
    <div className={`rm-lbl mb-capa${prop === '16:9' ? ' larga' : ''}`}><span>{titulo}</span>
      <button type="button" className="mb-capa-p" style={{ aspectRatio: prop.replace(':', ' / ') }} disabled={disabled} aria-label={src ? `Trocar: ${titulo}` : `Escolher: ${titulo}`} onClick={() => entrada.current.click()}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); e.stopPropagation(); const a = [...e.dataTransfer.files].find(y => y.type.startsWith('image/')); if (a) onChange(a); }}>{src ? <img src={src} alt="" /> : '＋ Escolher imagem'}</button>
      <small>{dica}</small>
      {src && <span className="mb-capa-a"><button type="button" disabled={disabled} onClick={() => entrada.current.click()}>Trocar</button><button type="button" disabled={disabled} onClick={() => onChange(salva ? null : undefined)}>Tirar</button></span>}
      <input ref={entrada} type="file" hidden accept={ACEITA_IMG} onChange={e => { if (e.target.files[0]) onChange(e.target.files[0]); e.target.value = ''; }} />
    </div>
  );
}
