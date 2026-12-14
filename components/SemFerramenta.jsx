'use client';
// Aviso de quem abriu uma ferramenta que o master não liberou para a conta.
import { limparAnexos } from './membros/nativo';
import { permitidas } from '@/lib/ferramentas';

export default function SemFerramenta({ app, user, nome }) {
  const outras = app ? [] : permitidas(user);
  const sair = async () => { await limparAnexos(); try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };
  return (
    <div className={app ? 'mb-app mb-acesso auth-wrap' : 'auth-wrap'} data-app={app || undefined}>
      <div className="auth-card">
        <div className="auth-logo">{app ? 'Academy' : <>mind<b>map</b></>}</div>
        <h1>{nome ? `Sem acesso ao ${nome}` : 'Nenhuma ferramenta liberada'}</h1>
        <p className="auth-sub">Esta ferramenta não está liberada para a sua conta ({user.email}). Fale com o administrador.</p>
        {outras.map(f => <a key={f.id} className="auth-btn auth-btn-link" href={f.href}>Abrir o {f.nome}</a>)}
        <div className="auth-foot"><button type="button" className="auth-link-btn" onClick={sair}>Sair</button></div>
      </div>
    </div>
  );
}
