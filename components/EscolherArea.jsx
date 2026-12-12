'use client';
// Master, ao clicar em Membros: qual área de membros abrir.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Janela } from './AdminTela';
import { call } from './api';

const pare = e => e.stopPropagation();   // nada do que acontece aqui chega ao mapa, que está por baixo

// alvo: onde a janela é desenhada (padrão: o <body>) · atual: id da área que já está aberta
export default function EscolherArea({ onClose, alvo, atual }) {
  const [areas, setAreas] = useState(null), [id, setId] = useState(''), [erro, setErro] = useState(''), [indo, setIndo] = useState(false);
  useEffect(() => { call('/api/membros/areas').then(l => { setAreas(l); setId(String(atual ?? l[0]?.id ?? '')); }, e => setErro(e.message)); }, [atual]);
  const abrir = e => { e.preventDefault(); const a = areas?.find(x => x.id === Number(id)); if (a) { setIndo(true); window.location.href = a.url; } };
  return createPortal(
    <div onPointerDown={pare} onPointerMove={pare} onPointerUp={pare} onClick={pare} onDoubleClick={pare} onContextMenu={pare} onWheel={pare} onPaste={pare} onCopy={pare} onKeyDown={pare}>
      <Janela titulo="Qual área de membros quer acessar?" busy={indo} onClose={onClose} onSubmit={abrir}>
        {!areas && !erro && <p>Carregando…</p>}
        {areas && <select className="esc-area" autoFocus aria-label="Área de membros" value={id} disabled={indo} onChange={e => setId(e.target.value)}>
          {areas.map(a => <option key={a.id} value={a.id}>{[a.nome, a.professores !== a.nome && a.professores].filter(Boolean).join(' · ')}{a.ativo ? '' : ' (inativa)'}</option>)}
        </select>}
        {areas?.length === 1 && <p>Só existe esta. Para criar outras, use <b>Funções admin › Área de membros</b>.</p>}
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={indo} onClick={onClose}>Cancelar</button><button className="primary" disabled={!id || indo}>{indo ? 'Abrindo…' : 'Abrir'}</button></div>
      </Janela>
    </div>, alvo || document.body);
}
