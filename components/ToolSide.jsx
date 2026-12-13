'use client';
// Sidebar das ferramentas (Roadmap e Kanban): fechada é um trilho com o menu hambúrguer. O visual está em roadmap/roadmap.css (.rm-side).
import { useState } from 'react';
import AdminMenu from './AdminMenu';
import AppMenu from './AppMenu';
import Notifications from './Notifications';
import AreasPanel from './AreasPanel';
import FuncionalidadesModal from './FuncionalidadesModal';
import SmtpModal, { BotaoSmtp } from './SmtpModal';
import SaldoPanel from './SaldoPanel';
import UsersPanel from './UsersPanel';

// nome: ['road', 'map'] (a segunda parte leva a cor da ferramenta) · children: o que aparece abaixo da conta, só com a sidebar aberta
export default function ToolSide({ current, nome, rotulo, user, open, onToggle, onDb, onLogout, children }) {
  const [painel, setPainel] = useState(''), admin = { usuarios: () => setPainel('usuarios'), areas: () => setPainel('areas'), funcionalidades: () => setPainel('funcionalidades'), smtp: () => setPainel('smtp'), saldo: () => setPainel('saldo'), banco: onDb };
  return (
    <aside className="rm-side" aria-label={`Menu do ${rotulo}`}>
      <div className="logo">
        <button type="button" className="burger" title={open ? 'Fechar menu' : 'Abrir menu'} aria-label="Menu" aria-expanded={open} onClick={onToggle}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3 4.5h12M3 9h12M3 13.5h12" /></svg>
        </button>
        {open && <span>{nome[0]}<b>{nome[1]}</b></span>}
      </div>
      {open && <AppMenu user={user} current={current} />}
      <div className={open ? 'userbox' : 'rm-rail'}>
        {open && <><div className="u-name">{user.nome} {user.sobrenome}{user.master && <em>master</em>}</div><div className="u-mail" title={user.email}>{user.email}</div></>}
        <div className="u-actions">
          <Notifications onAccepted={d => { window.location.href = `/p/${d.uuid}`; }} /><BotaoSmtp />
        </div>
        {!open && <AdminMenu trilho user={user} acoes={admin} />}
      </div>
      {open && <>{children}<AdminMenu user={user} acoes={admin} /><div className="side-foot"><button className="u-out" onClick={onLogout}>Sair</button></div></>}
      {painel === 'usuarios' && <UsersPanel user={user} onClose={() => setPainel('')} />}
      {painel === 'areas' && <AreasPanel onClose={() => setPainel('')} />}
      {painel === 'funcionalidades' && <FuncionalidadesModal onClose={() => setPainel('')} />}
      {painel === 'smtp' && <SmtpModal sistema onClose={() => setPainel('')} />}
      {painel === 'saldo' && <SaldoPanel onClose={() => setPainel('')} />}
    </aside>
  );
}
