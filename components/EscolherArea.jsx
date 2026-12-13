'use client';
// Qual Academy abrir: para o master, ao clicar em Academy, e para o aluno de mais de uma, ao entrar.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Janela } from './AdminTela';
import { call } from './api';

const pare = e => e.stopPropagation();   // nada do que acontece aqui chega ao mapa, que está por baixo

// alvo: onde a janela é desenhada (padrão: o <body>) · atual: id da Academy que já está aberta · rotuloSair: o texto do botão que fecha · obrigatorio: só fecha escolhendo ou pelo botão
export default function EscolherArea({ onClose, alvo, atual, rotuloSair = 'Cancelar', obrigatorio = false }) {
  const [areas, setAreas] = useState(null), [id, setId] = useState(''), [erro, setErro] = useState(''), [indo, setIndo] = useState(false);
  useEffect(() => { call('/api/membros/areas').then(l => { setAreas(l); setId(String(atual ?? l[0]?.id ?? '')); }, e => setErro(e.message)); }, [atual]);
  const abrir = e => { e.preventDefault(); const a = areas?.find(x => x.id === Number(id)); if (a) { setIndo(true); window.location.href = a.url; } };
  return createPortal(
    <div onPointerDown={pare} onPointerMove={pare} onPointerUp={pare} onClick={pare} onDoubleClick={pare} onContextMenu={pare} onWheel={pare} onPaste={pare} onCopy={pare} onKeyDown={pare}>
      <Janela titulo="Qual Academy quer acessar?" busy={indo} onClose={obrigatorio ? () => {} : onClose} onSubmit={abrir}>
        {!areas && !erro && <p>Carregando…</p>}
        {areas && <select className="esc-area" autoFocus aria-label="Academy" value={id} disabled={indo} onChange={e => setId(e.target.value)}>
          {areas.map(a => <option key={a.id} value={a.id}>{[a.nome, a.professores !== a.nome && a.professores].filter(Boolean).join(' · ')}{a.ativo ? '' : ' (inativa)'}</option>)}
        </select>}
        {areas?.length === 1 && !obrigatorio && <p>Só existe esta. Para criar outras, use <b>Funções admin › Academy</b>.</p>}
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={indo} onClick={onClose}>{rotuloSair}</button><button className="primary" disabled={!id || indo}>{indo ? 'Abrindo…' : 'Abrir'}</button></div>
      </Janela>
    </div>, alvo || document.body);
}
