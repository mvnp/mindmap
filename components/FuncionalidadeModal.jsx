'use client';
// Edita uma funcionalidade futura do painel da direita (só o master). Os textos têm microfone e ✦ IA.
import { useState } from 'react';
import { call } from './api';
import AiField from './roadmap/AiField';
import { Modal } from './roadmap/Modals';

const NIVEIS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n}</option>);

// url: a lista da ferramenta · f: a funcionalidade · departamentos: os da lista (só a de segurança tem) · onSaved(funcionalidade)
export default function FuncionalidadeModal({ url, f: atual, departamentos, onSaved, onClose }) {
  const [f, setF] = useState(() => ({ titulo: atual.titulo, descricao: atual.descricao, ajuda: atual.ajuda, departamento: atual.departamento, importancia: atual.importancia, urgencia: atual.urgencia, complexidade: atual.complexidade }));
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => v => setF(x => ({ ...x, [k]: v })), vazio = !f.titulo.trim() || !f.descricao.trim();
  const ai = { call, url: `${url}/sugerir`, semPesquisa: true, contexto: { 'Título': f.titulo, 'Descrição': f.descricao, 'Como ajuda o usuário': f.ajuda, Departamento: f.departamento } };
  const salvar = async e => {
    e.preventDefault(); if (vazio || busy) return;
    setBusy(true); setErr('');
    try { onSaved(await call(`${url}/${atual.id}`, 'PATCH', f)); onClose(); } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <Modal title="Editar funcionalidade" onClose={onClose} busy={busy} wide>
      <form className="rm-form" onSubmit={salvar}>
        <label>Título<AiField ai={ai} campo="titulo" autoFocus disabled={busy} maxLength={200} value={f.titulo} onChange={set('titulo')} /></label>
        <label>Descrição<AiField ai={ai} campo="descricao" multiline rows={4} disabled={busy} maxLength={2000} value={f.descricao} onChange={set('descricao')} placeholder="O que ela faz, para quem usa" /></label>
        <label>Como ajuda o usuário (opcional)<AiField ai={ai} campo="ajuda" multiline rows={3} disabled={busy} maxLength={2000} value={f.ajuda} onChange={set('ajuda')} placeholder="O ganho para quem usa a ferramenta" /><small>Não aparece na lista. Vai no texto do botão de copiar para a IA.</small></label>
        {departamentos.length > 0 && <label>Departamento<select disabled={busy} value={f.departamento} onChange={e => set('departamento')(e.target.value)}>{!atual.departamento && <option value="">Sem departamento</option>}{departamentos.map(d => <option key={d}>{d}</option>)}</select></label>}
        <div className="fnc-niveis">
          <label>Importância<select disabled={busy} value={f.importancia} onChange={e => set('importancia')(Number(e.target.value))}>{NIVEIS}</select></label>
          <label>Urgência<select disabled={busy} value={f.urgencia ?? ''} onChange={e => set('urgencia')(Number(e.target.value) || null)}><option value="">Sem urgência</option>{NIVEIS}</select></label>
          <label>Complexidade<select disabled={busy} value={f.complexidade ?? ''} onChange={e => set('complexidade')(e.target.value || null)}><option value="">Não definida</option><option value="B">Baixa</option><option value="M">Média</option><option value="A">Alta</option></select></label>
        </div>
        <div className="modal-actions"><span className="msg bad" role="alert">{err}</span><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="primary" disabled={busy || vazio}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}
