'use client';
// Alunos da Academy (modo Editar): cadastrar, liberar a entrada (ativo), os cursos e as compras, e retirar. Só aparece o que é desta Academy.
import { useCallback, useEffect, useState } from 'react';
import { diaBR, hoje } from '@/lib/membros-core';
import { call } from '../api';
import { Confirm, Modal } from '../roadmap/Modals';
import { maskPhone } from '../AuthShell';
import { ComprasDoAluno } from '../Compras';
import Icone from './Icone';
import Matriculas, { paraEnviar } from './Matriculas';
import { NaMoldura, useMembros } from './Shell';

const SEM_ENVIO = 'O convite não foi por e-mail, porque a sua conta não envia e-mails. Configure o seu SMTP no menu da conta, em “Meu e-mail de envio”, ou peça à pessoa para usar “Esqueci a senha” na tela de entrada.';
const API = '/api/membros/alunos', semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function Alunos({ arvore, produtos }) {
  const { area } = useMembros(), [lista, setLista] = useState(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [busca, setBusca] = useState(''), [dlg, setDlg] = useState(null), [enviando, setEnviando] = useState(0), [mudando, setMudando] = useState(0);
  const ler = useCallback(() => call(`${API}?area=${area.id}`).then(l => { setLista(l); setErro(''); }, e => setErro(e.message)), [area.id]);
  useEffect(() => { ler(); }, [ler]);
  const cursos = new Map(arvore.flatMap(p => p.cursos).map(c => [c.id, c])), q = semAcento(busca.trim()), vistos = (lista || []).filter(u => !q || semAcento(`${u.nome} ${u.email}`).includes(q));
  const salvo = msg => { setDlg(null); setAviso(msg); ler(); };
  const titulos = Object.fromEntries([...cursos].map(([id, c]) => [id, c.titulo]));
  const ativar = async u => {
    setMudando(u.id); setErro(''); setAviso('');
    try { const n = await call(`${API}/${u.id}`, 'PATCH', { area: area.id, ativo: !u.ativo }); setLista(l => l.map(x => (x.id === n.id ? n : x))); setAviso(n.ativo ? `${n.nome} já pode entrar.` : `${n.nome} não entra mais em ${area.nome}.`); } catch (e) { setErro(e.message); }
    setMudando(0);
  };
  const convidar = async u => {
    setEnviando(u.id); setErro(''); setAviso('');
    try { const r = await call(`${API}/${u.id}/convite`, 'POST', { area: area.id }); if (r.convite) setAviso(`Convite enviado de novo para ${u.email}.`); else setErro(r.semEnvio ? SEM_ENVIO : 'O e-mail não saiu. Tente de novo mais tarde.'); } catch (e) { setErro(e.message); }
    setEnviando(0);
  };
  return (
    <main className="mb-edicao">
      <div className="mb-ed-topo"><div><h1>Alunos</h1><p>Quem estuda em {area.nome}. Todo aluno nasce inativo e só entra depois que você libera ou registra uma compra dele. A mesma pessoa pode ser aluna de outros professores, com o mesmo login.</p></div>
        <button type="button" className="mb-btn cor" onClick={() => setDlg({ k: 'form' })}><Icone n="mais" t={16} /> Novo aluno</button></div>
      <div className="mb-alunos">
        {erro && <p className="mb-erro" role="alert">{erro}</p>}{aviso && <p className="mb-aviso" role="status">{aviso}</p>}
        {!lista && !erro && <p className="mb-vazio">Carregando…</p>}
        {lista?.length > 0 && <input type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar aluno" value={busca} onChange={e => setBusca(e.target.value)} />}
        {lista && !vistos.length && <p className="mb-vazio">{lista.length ? 'Nenhum aluno encontrado.' : 'Nenhum aluno ainda.'}</p>}
        {vistos.map(u => (
          <section key={u.id} aria-label={u.nome} className={u.ativo ? '' : 'off'}>
            <div><b>{u.nome}</b> <i className={`cmp-sit ${u.ativo ? 'ok' : 'bad'}`}>{u.ativo ? 'Ativo' : 'Inativo'}</i><small>{u.email}</small>{(u.dados?.whatsapp || u.dados?.telefone) && <small>{u.dados.whatsapp ? `WhatsApp ${maskPhone(u.dados.whatsapp)}` : maskPhone(u.dados.telefone)}</small>}{u.pendente && <small className="aviso">Ainda não criou a senha. <button type="button" disabled={enviando === u.id} onClick={() => convidar(u)}>{enviando === u.id ? 'Enviando…' : 'Reenviar o convite'}</button></small>}</div>
            <ul>{u.cursos.map(id => { const ate = u.prazos[id]; return <li key={id}>{cursos.get(id)?.titulo || 'Curso'}{ate && <small className={ate < hoje() ? 'aviso' : ''}> {ate < hoje() ? 'venceu em' : 'até'} {diaBR(ate)}</small>}</li>; })}{!u.cursos.length && <li className="nada">Nenhum curso liberado</li>}</ul>
            <span className="mb-ferr" role="group" aria-label={`Editar ${u.nome}`}><button type="button" disabled={mudando === u.id} className={u.ativo ? '' : 'on'} title={u.ativo ? 'Ativo: clique para impedir a entrada' : 'Inativo: clique para liberar a entrada'} aria-label={`${u.ativo ? 'Desativar' : 'Liberar'} ${u.nome}`} onClick={() => ativar(u)}><Icone n={u.ativo ? 'aberto' : 'cadeado'} t={15} /></button><button type="button" title={u.compras ? `Compras (${u.compras})` : 'Compras'} aria-label={`Compras de ${u.nome}`} onClick={() => setDlg({ k: 'compras', u })}><Icone n="etiqueta" t={15} /></button><button type="button" title="Editar os dados e os cursos" aria-label={`Editar ${u.nome}`} onClick={() => setDlg({ k: 'form', u })}><Icone n="lapis" t={15} /></button><button type="button" className="del" title="Retirar da Academy" aria-label={`Retirar ${u.nome} da Academy`} onClick={() => setDlg({ k: 'tirar', u })}><Icone n="lixo" t={15} /></button></span>
          </section>
        ))}
      </div>
      {dlg && <NaMoldura>
        {dlg.k === 'form' && <Formulario u={dlg.u} area={area} arvore={arvore} produtos={produtos} onSalvo={salvo} onClose={() => setDlg(null)} />}
        {dlg.k === 'compras' && <ComprasDoAluno aluno={dlg.u} area={area} produtos={produtos} titulos={titulos} onMudou={ler} onClose={() => setDlg(null)} />}
        {dlg.k === 'tirar' && <Confirm title={`Retirar ${dlg.u.nome}?`} label="Retirar" onConfirm={async () => { await call(`${API}/${dlg.u.id}?area=${area.id}`, 'DELETE'); ler(); }} onClose={() => setDlg(null)}
          text={`A pessoa perde o acesso a todos os cursos de ${area.nome}. A conta dela, o progresso e os cursos de outros professores continuam: se você a cadastrar de novo, ela retoma de onde parou.`} />}
      </NaMoldura>}
    </main>
  );
}

// u vazio = aluno novo
function Formulario({ u, area, arvore, produtos, onSalvo, onClose }) {
  const [f, setF] = useState({ nome: '', sobrenome: '', email: '', ...u?.dados, telefone: maskPhone(u?.dados?.telefone || ''), whatsapp: maskPhone(u?.dados?.whatsapp || ''), aniversario: u?.dados?.aniversario || '', senha: '', ativo: !!u?.ativo, produto: '', cursos: u?.cursos || [], prazos: u?.prazos || {} }), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const campo = (k, rotulo, extra) => <label>{rotulo}<input required autoComplete="off" disabled={busy} value={f[k]} onChange={e => setF(s => ({ ...s, [k]: e.target.value }))} {...extra} /></label>;
  const fone = (k, rotulo) => campo(k, rotulo, { type: 'tel', inputMode: 'numeric', required: false, placeholder: '(11) 91234-5678', onChange: e => setF(s => ({ ...s, [k]: maskPhone(e.target.value) })) });
  const pessoais = <><div className="mb-cols2">{campo('nome', 'Nome', { maxLength: 60 })}{campo('sobrenome', 'Sobrenome', { maxLength: 60 })}</div>
    <div className="mb-cols3">{fone('telefone', 'Telefone')}{fone('whatsapp', 'WhatsApp')}{campo('aniversario', 'Aniversário', { type: 'date', required: false, min: '1900-01-01', max: hoje() })}</div></>;
  const salvar = async e => {
    e.preventDefault(); setBusy(true); setErro('');
    try {
      if (u) { const { nome, sobrenome, telefone, whatsapp, aniversario } = f; await call(`${API}/${u.id}`, 'PATCH', { area: area.id, ativo: f.ativo, cursos: paraEnviar(f), ...(u.dados && { dados: { nome, sobrenome, telefone, whatsapp, aniversario } }) }); return onSalvo(`Cadastro de ${u.nome} atualizado.`); }
      const r = await call(API, 'POST', { ...f, area: area.id, cursos: paraEnviar(f) }), quem = r.aluno.nome, espera = r.aluno.ativo ? '' : ' O cadastro está inativo: libere a entrada quando quiser, no cadeado.';
      onSalvo((!r.existia && f.senha ? `${quem} foi cadastrado(a) com a senha que você definiu.` : r.convite ? `${quem} foi cadastrado(a) e recebeu um e-mail para criar a senha.` : r.semEnvio ? `${quem} foi cadastrado(a). ${SEM_ENVIO}` : r.convite === false ? `${quem} foi cadastrado(a), mas o e-mail com o convite não saiu. Use “Reenviar o convite”.` : `${quem} já tinha conta: entra com o login de sempre.`) + espera);
    } catch (x) { setErro(x.message); setBusy(false); }
  };
  return (
    <Modal title={u ? `Editar ${u.nome}` : 'Novo aluno'} onClose={onClose} busy={busy} wide className="mb-modal">
      <form className="mb-aluno-f" onSubmit={salvar}>
        <div className="rm-form mb-form">
          {!u && <>{campo('email', 'E-mail da compra', { type: 'email', maxLength: 254, autoFocus: true, placeholder: 'pessoa@exemplo.com' })}
            {pessoais}
            {campo('senha', 'Senha inicial', { type: 'password', required: false, minLength: 8, maxLength: 128, autoComplete: 'new-password', placeholder: 'Em branco: a pessoa cria a dela' })}
            <p className="ct-hint">A senha é guardada criptografada. Em branco, a pessoa recebe um e-mail com o link para criar a dela. Se o e-mail já tem conta, os dados e a senha dela não mudam.</p></>}
          {u && (u.dados ? pessoais : <p className="ct-hint">Esta pessoa também usa a conta fora desta Academy. Só ela ou o administrador muda os dados.</p>)}
          {!u && <label>O que a pessoa comprou<select disabled={busy} value={f.produto} onChange={e => setF(s => ({ ...s, produto: e.target.value }))}><option value="">Nada ainda</option>{produtos.filter(p => p.cursos.length).map(p => <option key={p.id} value={p.id}>{p.titulo}{p.ativo ? '' : ' (inativo)'}</option>)}</select><small>Registra a compra com a data de hoje, libera os cursos do produto e já ativa o aluno. Para mudar data ou valor, use Compras, na lista.</small></label>}
          <label className="mb-ativo"><input type="checkbox" checked={f.ativo || !!f.produto} disabled={busy || !!f.produto} onChange={e => setF(s => ({ ...s, ativo: e.target.checked }))} /><span>Ativo<small>Marcado, o aluno entra na Academy. Desmarcado, não passa do login.</small></span></label>
          <Matriculas f={f} muda={setF} grupos={arvore} vazio="Nenhum curso nesta Academy ainda. Crie um em Início." />
        </div>
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}
