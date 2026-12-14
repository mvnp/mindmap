'use client';
// Aviso de quem abriu uma ferramenta que o master não liberou para a conta.
import { permitidas } from '@/lib/ferramentas';
import { useApp } from './ModoApp';
import { limparAnexos } from './membros/nativo';

export default function SemFerramenta({ user, nome }) {
  const app = useApp(), outras = app ? [] : permitidas(user);
  const sair = async () => { await limparAnexos(); try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        {app ? <div className="mb-logo">Academy</div> : <div className="auth-logo">mind<b>map</b></div>}
        <h1>{app ? 'Nenhum curso liberado' : nome ? `Sem acesso ao ${nome}` : 'Nenhuma ferramenta liberada'}</h1>
        <p className="auth-sub">{app ? `Esta conta (${user.email}) ainda não tem acesso à Academy. Fale com o seu professor.` : `Esta ferramenta não está liberada para a sua conta (${user.email}). Fale com o administrador.`}</p>
        {outras.map(f => <a key={f.id} className="auth-btn auth-btn-link" href={f.href}>Abrir o {f.nome}</a>)}
        <div className="auth-foot"><button type="button" className="auth-link-btn" onClick={sair}>Sair</button></div>
      </div>
    </div>
  );
}
