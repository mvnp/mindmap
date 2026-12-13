'use client';
// Conta de envio de e-mails (SMTP). sistema: a geral, em Funções admin (só o master). Sem isso, a da própria pessoa.
import { useEffect, useState } from 'react';
import { Janela, Solta } from './AdminTela';
import { Field } from './AuthShell';
import { call } from './api';

const VAZIO = { host: '', porta: 587, seguranca: 'auto', usuario: '', senha: '', nome: '', email: '' };

export default function SmtpModal({ sistema, onClose }) {
  const url = sistema ? '/api/admin/smtp' : '/api/smtp';
  const [d, setD] = useState(null), [f, setF] = useState(VAZIO), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [ok, setOk] = useState(''), [tirar, setTirar] = useState(false);
  const recebe = x => { setD(x); setF({ ...VAZIO, ...Object.fromEntries(Object.keys(VAZIO).filter(k => x[k] !== undefined).map(k => [k, x[k]])), novasContas: x.novasContas }); setTirar(false); };
  useEffect(() => { call(url).then(recebe, e => setErr(e.message)); }, [url]);
  const set = k => e => { setOk(''); const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setF(s => ({ ...s, [k]: v })); };
  const lancar = async (nome, fn) => { setBusy(nome); setErr(''); setOk(''); try { setOk(await fn()); } catch (e) { setErr(e.message); } setBusy(''); };
  const salvar = e => { e.preventDefault(); lancar('salvar', async () => { recebe(await call(url, 'PUT', f)); return 'Configuração salva.'; }); };
  const testar = () => lancar('teste', async () => `E-mail de teste enviado para ${(await call(`${url}/teste`, 'POST', f)).para}. Confira também a caixa de spam.`);
  const remover = () => (tirar ? lancar('tirar', async () => { recebe(await call(url, 'DELETE')); return 'Configuração removida.'; }) : setTirar(true));
  const salva = d?.origem === 'banco', vazio = !f.host.trim(), exige = !sistema || !vazio || !!d?.origem;   // no sistema, dá para salvar só a opção das contas novas
  const situacao = !d ? '' : sistema
    ? { banco: 'Por esta conta saem a confirmação de cadastro, a recuperação de senha e os convites de quem não tem SMTP próprio.', env: 'Em uso agora: a configuração do arquivo .env do servidor. Ao salvar uma mudança aqui, vale a daqui.' }[d.origem] || 'Nenhum SMTP configurado: por enquanto, os e-mails só aparecem no log do servidor.'
    : salva ? 'Os convites que você envia saem por esta conta.' : d.sistema ? 'Você ainda não configurou o seu. Enquanto isso, os seus convites saem pelo e-mail do sistema.' : 'Você ainda não configurou o seu, e a sua conta não usa o e-mail do sistema. Enquanto isso, os seus convites não são enviados por e-mail.';
  return (
    <Solta onEsc={() => !busy && onClose()}>
      <Janela titulo={sistema ? 'E-mail do sistema (SMTP)' : 'Meu e-mail de envio (SMTP)'} busy={!!busy} onClose={onClose} onSubmit={salvar}>
        {d ? <fieldset disabled={!!busy}>
          <p className="usr-nota">{situacao}</p>
          <div className="auth-row">
            <Field label="Servidor" required={exige} maxLength={253} autoComplete="off" spellCheck={false} placeholder="smtp.gmail.com" value={f.host} onChange={set('host')} autoFocus />
            <Field label="Porta" type="number" required={exige} min={1} max={65535} value={f.porta} onChange={set('porta')} />
          </div>
          <label className="auth-field"><span>Segurança</span><select value={f.seguranca} onChange={set('seguranca')}><option value="auto">Automática, conforme a porta</option><option value="ssl">SSL/TLS (porta 465)</option><option value="starttls">STARTTLS obrigatório (porta 587)</option></select></label>
          <div className="auth-row">
            <Field label="Usuário" maxLength={254} autoComplete="off" spellCheck={false} placeholder="Geralmente, o e-mail completo" value={f.usuario} onChange={set('usuario')} />
            <Field label="Senha" type="password" maxLength={500} autoComplete="new-password" placeholder={d.temSenha ? 'Em branco: não muda' : undefined} value={f.senha} onChange={set('senha')} />
          </div>
          <div className="auth-row">
            <Field label="Nome do remetente" maxLength={80} autoComplete="off" placeholder="Como aparece para quem recebe" value={f.nome} onChange={set('nome')} />
            <Field label="E-mail do remetente" type="email" required={exige} maxLength={254} autoComplete="off" value={f.email} onChange={set('email')} />
          </div>
          {sistema && <label className="usr-op"><input type="checkbox" checked={f.novasContas} onChange={set('novasContas')} /><span><b>Contas novas usam o SMTP do sistema</b><small>Vale para quem se cadastra sozinho e é a escolha inicial ao criar um usuário. Para mudar numa conta, use Usuários › Editar. A confirmação de cadastro e a recuperação de senha sempre são enviadas</small></span></label>}
        </fieldset> : !err && <p>Carregando…</p>}
        {err && <p className="warn" role="alert">{err}</p>}
        {ok && <p className="smtp-ok" role="status">{ok}</p>}
        <div className="modal-actions smtp-ac">
          {salva && <button type="button" className={tirar ? 'danger' : ''} disabled={!!busy} onClick={remover}>{tirar ? 'Confirmar remoção' : 'Remover'}</button>}
          <button type="button" disabled={!d || !!busy || vazio} onClick={testar}>{busy === 'teste' ? 'Enviando…' : 'Enviar teste'}</button>
          <i /><button type="button" disabled={!!busy} onClick={onClose}>Fechar</button><button className="primary" disabled={!d || !!busy}>{busy === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </Janela>
    </Solta>
  );
}

// ícone de envelope ao lado das notificações, nas sidebars
export function BotaoSmtp() {
  const [aberto, setAberto] = useState(false);
  return <><button type="button" title="Meu e-mail de envio (SMTP)" aria-label="Meu e-mail de envio (SMTP)" onClick={() => setAberto(true)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 5h18v14H3zM3.5 6l8.5 7 8.5-7" /></svg></button>{aberto && <SmtpModal onClose={() => setAberto(false)} />}</>;
}
