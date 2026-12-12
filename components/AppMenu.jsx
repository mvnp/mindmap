'use client';
// menu das sidebars: alterna entre as ferramentas que a pessoa pode abrir. Em Membros, o master escolhe antes qual área abrir
import { useState } from 'react';
import { permitidas } from '@/lib/ferramentas';
import EscolherArea from './EscolherArea';

export default function AppMenu({ user, current }) {
  const [escolher, setEscolher] = useState(false);
  const clicar = (e, id) => { if (id === current) e.preventDefault(); else if (id === 'membros' && user.master && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); setEscolher(true); } };
  return (
    <nav className="appmenu" aria-label="Ferramentas">
      {permitidas(user).map(a => (
        <a key={a.id} href={a.href} className={`${a.id}${a.id === current ? ' on' : ''}`} aria-current={a.id === current ? 'page' : undefined}
          onClick={e => clicar(e, a.id)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.d} /></svg>{a.nome}
        </a>
      ))}
      {escolher && <EscolherArea onClose={() => setEscolher(false)} />}
    </nav>
  );
}
