'use client';
// Sidebar das ferramentas (Roadmap e Kanban): fechada é um trilho com o menu hambúrguer. O visual está em roadmap/roadmap.css (.rm-side).
import AppMenu from './AppMenu';
import Notifications from './Notifications';

// nome: ['road', 'map'] (a segunda parte leva a cor da ferramenta) · children: o que aparece abaixo da conta, só com a sidebar aberta
export default function ToolSide({ current, nome, rotulo, user, open, onToggle, onDb, onLogout, children }) {
  return (
    <aside className="rm-side" aria-label={`Menu do ${rotulo}`}>
      <div className="logo">
        <button type="button" className="burger" title={open ? 'Fechar menu' : 'Abrir menu'} aria-label="Menu" aria-expanded={open} onClick={onToggle}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3 4.5h12M3 9h12M3 13.5h12" /></svg>
        </button>
        {open && <span>{nome[0]}<b>{nome[1]}</b></span>}
      </div>
      {open && <AppMenu current={current} />}
      <div className={open ? 'userbox' : 'rm-rail'}>
        {open && <><div className="u-name">{user.nome} {user.sobrenome}{user.master && <em>master</em>}</div><div className="u-mail" title={user.email}>{user.email}</div></>}
        <div className="u-actions">
          <Notifications onAccepted={d => { window.location.href = `/p/${d.uuid}`; }} />
          {user.master && <button onClick={onDb} title="Ver as tabelas e os dados do banco" aria-label="Banco de dados">
            {open ? 'Banco de dados' : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></svg>}
          </button>}
        </div>
      </div>
      {open && <>{children}<div className="side-foot"><button className="u-out" onClick={onLogout}>Sair</button></div></>}
    </aside>
  );
}
