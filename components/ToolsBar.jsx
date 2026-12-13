'use client';
import { IconeAdmin } from './AdminMenu';

// Barra de ferramentas: segunda sidebar, à esquerda da principal. Fechada por padrão.
// Cada ferramenta nova é um item aqui: { id, label, icon, masterOnly?, onClick(actions) }.
// actions = o que o editor expõe às ferramentas (ver <ToolsBar> em MindMap.jsx).
const TOOLS = [
  { id: 'usuarios', label: 'Usuários', masterOnly: true, onClick: a => a.openUsers(), icon: <IconeAdmin id="usuarios" size={22} /> },
  { id: 'areas', label: 'Academy', masterOnly: true, onClick: a => a.openAreas(), icon: <IconeAdmin id="areas" size={22} /> },
  { id: 'funcionalidades', label: 'Funcionalidades', masterOnly: true, onClick: a => a.openFunc(), icon: <IconeAdmin id="funcionalidades" size={22} /> },
  { id: 'saldo', label: 'Saldo de IA', masterOnly: true, onClick: a => a.openSaldo(), icon: <IconeAdmin id="saldo" size={22} /> },
  {
    id: 'banco', label: 'Banco de dados', masterOnly: true, onClick: a => a.openDb(),
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
      </svg>
    ),
  },
];

export default function ToolsBar({ open, user, actions }) {
  const tools = TOOLS.filter(t => !t.masterOnly || user.master);
  return (
    <aside id="tools-bar" className="tools ui" aria-label="Ferramentas" aria-hidden={!open}>
      {tools.map(t => <button key={t.id} type="button" title={t.label} aria-label={t.label} onClick={() => t.onClick(actions)}>{t.icon}</button>)}
      {!tools.length && <p className="tools-empty">em breve</p>}
    </aside>
  );
}
