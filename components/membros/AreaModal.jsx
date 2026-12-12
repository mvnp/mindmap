'use client';
// Nome e endereço da área de membros aberta. Ativar, excluir e escolher quem administra é do master, em Funções admin.
import { useState } from 'react';
import { slugDe } from '@/lib/membros-core';
import { call } from '../api';
import { VoiceField } from '../Voice';
import { Modal } from '../roadmap/Modals';

export default function AreaModal({ area, onSalvo, onClose }) {
  const [f, setF] = useState({ nome: area.nome, slug: area.slug }), [busy, setBusy] = useState(false), [erro, setErro] = useState(''), [copiado, setCopiado] = useState(false);
  const set = k => v => setF(s => ({ ...s, [k]: v })), link = `${window.location.origin}${area.url}`;
  const salvar = async () => { setBusy(true); setErro(''); try { onSalvo(await call(`/api/membros/areas/${area.id}`, 'PATCH', f)); } catch (e) { setErro(e.message); setBusy(false); } };
  const copiar = async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); } catch { setErro('Não consegui copiar: selecione o link e copie.'); } };
  return (
    <Modal title="Nome e link da área" onClose={onClose} busy={busy} wide className="mb-modal">
      <div className="rm-form mb-form">
        <label>Nome<VoiceField disabled={busy} maxLength={40} value={f.nome} onChange={set('nome')} autoFocus /><small>Aparece no topo da página, no lugar do logotipo, e nos convites por e-mail.</small></label>
        <label>Endereço<input disabled={busy} maxLength={80} value={f.slug} onChange={e => set('slug')(e.target.value)} onBlur={() => set('slug')(slugDe(f.slug) || slugDe(f.nome))} /><small>Mudar o endereço faz o link antigo parar de funcionar.</small></label>
        <div className="rm-lbl"><span>Link para os seus alunos</span><span className="mb-link"><code>{link}</code><button type="button" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar'}</button></span><small>Só abre para quem está em Alunos, depois de entrar com o próprio login.</small></div>
      </div>
      {erro && <p className="warn" role="alert">{erro}</p>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="button" className="primary" disabled={busy || !f.nome.trim()} onClick={salvar}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
    </Modal>
  );
}
