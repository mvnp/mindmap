// menu das sidebars: alterna entre as ferramentas (Mindmap, Roadmap e Kanban)
const APPS = [
  { id: 'mindmap', nome: 'Mindmap', href: '/meus-mapas', d: 'M4 12h5M9 12c4 0 3-7 7-7M9 12c4 0 3 7 7 7M9 12h7M16 5h4M16 12h4M16 19h4' },
  { id: 'roadmap', nome: 'Roadmap', href: '/roadmap', d: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5' },
  { id: 'kanban', nome: 'Kanban', href: '/kanban', d: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z' },
];
export default function AppMenu({ current }) {
  return (
    <nav className="appmenu" aria-label="Ferramentas">
      {APPS.map(a => (
        <a key={a.id} href={a.href} className={`${a.id}${a.id === current ? ' on' : ''}`} aria-current={a.id === current ? 'page' : undefined}
          onClick={a.id === current ? e => e.preventDefault() : undefined}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.d} /></svg>{a.nome}
        </a>
      ))}
    </nav>
  );
}
