'use client';
// Alunos da Academy (modo Editar): cadastrar pelo e-mail, liberar cursos e retirar. Só aparece o que é desta Academy; a senha é sempre da pessoa.
import { useCallback, useEffect, useState } from 'react';
import { diaBR, hoje } from '@/lib/membros-core';
import { call } from '../api';
import { Confirm, Modal } from '../roadmap/Modals';
import Icone from './Icone';
import Matriculas, { paraEnviar } from './Matriculas';
import { NaMoldura, useMembros } from './Shell';

const SEM_ENVIO = 'O convite não foi por e-mail, porque a sua conta não envia e-mails. Configure o seu SMTP no menu da conta, em “Meu e-mail de envio”, ou peça à pessoa para usar “Esqueci a senha” na tela de entrada.';
const API = '/api/membros/alunos', semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function Alunos({ arvore, produtos }) {
  const { area } = useMembros(), [lista, setLista] = useState(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [busca, setBusca] = useState(''), [dlg, setDlg] = useState(null), [enviando, setEnviando] = useState(0);
  const ler = useCallback(() => call(`${API}?area=${area.id}`).then(l => { setLista(l); setErro(''); }, e => setErro(e.message)), [area.id]);
  useEffect(() => { ler(); }, [ler]);
  const cursos = new Map(arvore.flatMap(p => p.cursos).map(c => [c.id, c])), q = semAcento(busca.trim()), vistos = (lista || []).filter(u => !q || semAcento(`${u.nome} ${u.email}`).includes(q));
  const salvo = msg => { setDlg(null); setAviso(msg); ler(); };
  const convidar = async u => {
    setEnviando(u.id); setErro(''); setAviso('');
    try { const r = await call(`${API}/${u.id}/convite`, 'POST', { area: area.id }); if (r.convite) setAviso(`Convite enviado de novo para ${u.email}.`); else setErro(r.semEnvio ? SEM_ENVIO : 'O e-mail não saiu. Tente de novo mais tarde.'); } catch (e) { setErro(e.message); }
    setEnviando(0);
  };
  return (
    <main className="mb-edicao">
      <div className="mb-ed-topo"><div><h1>Alunos</h1><p>Quem estuda em {area.nome}. Vendeu um curso? Cadastre a pessoa pelo e-mail da compra e libere o que ela comprou. A mesma pessoa pode ser aluna de outros professores, com o mesmo login.</p></div>
        <button type="button" className="mb-btn cor" onClick={() => setDlg({ k: 'form' })}><Icone n="mais" t={16} /> Novo aluno</button></div>
      <div className="mb-alunos">
        {erro && <p className="mb-erro" role="alert">{erro}</p>}{aviso && <p className="mb-aviso" role="status">{aviso}</p>}
        {!lista && !erro && <p className="mb-vazio">Carregando…</p>}
        {lista?.length > 0 && <input type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar aluno" value={busca} onChange={e => setBusca(e.target.value)} />}
        {lista && !vistos.length && <p className="mb-vazio">{lista.length ? 'Nenhum aluno encontrado.' : 'Nenhum aluno ainda.'}</p>}
        {vistos.map(u => (
          <section key={u.id} aria-label={u.nome}>
            <div><b>{u.nome}</b><small>{u.email}</small>{u.pendente && <small className="aviso">Ainda não criou a senha. <button type="button" disabled={enviando === u.id} onClick={() => convidar(u)}>{enviando === u.id ? 'Enviando…' : 'Reenviar o convite'}</button></small>}</div>
            <ul>{u.cursos.map(id => { const ate = u.prazos[id]; return <li key={id}>{cursos.get(id)?.titulo || 'Curso'}{ate && <small className={ate < hoje() ? 'aviso' : ''}> {ate < hoje() ? 'venceu em' : 'até'} {diaBR(ate)}</small>}</li>; })}{!u.cursos.length && <li className="nada">Nenhum curso liberado</li>}</ul>
            <span className="mb-ferr" role="group" aria-label={`Editar ${u.nome}`}><button type="button" title="Editar os cursos" aria-label={`Editar os cursos de ${u.nome}`} onClick={() => setDlg({ k: 'form', u })}><Icone n="lapis" t={15} /></button><button type="button" className="del" title="Retirar da Academy" aria-label={`Retirar ${u.nome} da Academy`} onClick={() => setDlg({ k: 'tirar', u })}><Icone n="lixo" t={15} /></button></span>
          </section>
        ))}
      </div>
      {dlg && <NaMoldura>
        {dlg.k === 'form' && <Formulario u={dlg.u} area={area} arvore={arvore} produtos={produtos} onSalvo={salvo} onClose={() => setDlg(null)} />}
        {dlg.k === 'tirar' && <Confirm title={`Retirar ${dlg.u.nome}?`} label="Retirar" onConfirm={async () => { await call(`${API}/${dlg.u.id}?area=${area.id}`, 'DELETE'); ler(); }} onClose={() => setDlg(null)}
          text={`A pessoa perde o acesso a todos os cursos de ${area.nome}. A conta dela, o progresso e os cursos de outros professores continuam: se você a cadastrar de novo, ela retoma de onde parou.`} />}
      </NaMoldura>}
    </main>
  );
}

// u vazio = aluno novo
function Formulario({ u, area, arvore, produtos, onSalvo, onClose }) {
  const [f, setF] = useState({ nome: '', sobrenome: '', email: '', cursos: u?.cursos || [], prazos: u?.prazos || {} }), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const campo = (k, rotulo, extra) => <label>{rotulo}<input required autoComplete="off" disabled={busy} value={f[k]} onChange={e => setF(s => ({ ...s, [k]: e.target.value }))} {...extra} /></label>;
  const salvar = async e => {
    e.preventDefault(); setBusy(true); setErro('');
    try {
      if (u) { await call(`${API}/${u.id}`, 'PATCH', { area: area.id, cursos: paraEnviar(f) }); return onSalvo(`Cursos de ${u.nome} atualizados.`); }
      const r = await call(API, 'POST', { ...f, area: area.id, cursos: paraEnviar(f) }), quem = r.aluno.nome;
      onSalvo(r.convite ? `${quem} foi cadastrado(a) e recebeu um e-mail para criar a senha.` : r.semEnvio ? `${quem} foi cadastrado(a). ${SEM_ENVIO}` : r.convite === false ? `${quem} foi cadastrado(a), mas o e-mail com o convite não saiu. Use “Reenviar o convite”.` : `${quem} já tinha conta: os cursos já estão liberados no login de sempre.`);
    } catch (x) { setErro(x.message); setBusy(false); }
  };
  return (
    <Modal title={u ? `Cursos de ${u.nome}` : 'Novo aluno'} onClose={onClose} busy={busy} wide className="mb-modal">
      <form className="mb-aluno-f" onSubmit={salvar}>
        <div className="rm-form mb-form">
          {!u && <>{campo('email', 'E-mail da compra', { type: 'email', maxLength: 254, autoFocus: true, placeholder: 'pessoa@exemplo.com' })}
            <div className="mb-cols2">{campo('nome', 'Nome', { maxLength: 60 })}{campo('sobrenome', 'Sobrenome', { maxLength: 60 })}</div>
            <p className="ct-hint">Se o e-mail ainda não tem conta, a pessoa recebe um link para criar a senha. Se já tem, os cursos entram na conta dela, e o nome continua o que ela usa.</p></>}
          <Matriculas f={f} muda={setF} grupos={arvore} produtos={produtos} vazio="Nenhum curso nesta Academy ainda. Crie um em Início." />
        </div>
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}
