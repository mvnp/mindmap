// menu das sidebars: alterna entre as ferramentas que a pessoa pode abrir
import { permitidas } from '@/lib/ferramentas';

export default function AppMenu({ user, current }) {
  return (
    <nav className="appmenu" aria-label="Ferramentas">
      {permitidas(user).map(a => (
        <a key={a.id} href={a.href} className={`${a.id}${a.id === current ? ' on' : ''}`} aria-current={a.id === current ? 'page' : undefined}
          onClick={a.id === current ? e => e.preventDefault() : undefined}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.d} /></svg>{a.nome}
        </a>
      ))}
    </nav>
  );
}
