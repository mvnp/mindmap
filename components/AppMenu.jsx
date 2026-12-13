'use client';
// menu das sidebars: alterna entre as ferramentas. As que a pessoa não pode abrir aparecem desabilitadas. Na Academy, o master escolhe antes qual Academy abrir
import { useState } from 'react';
import { CATALOG, FERRAMENTAS, pode } from '@/lib/ferramentas';
import EscolherArea from './EscolherArea';

export default function AppMenu({ user, current }) {
  const [escolher, setEscolher] = useState(false);
  const clicar = (e, id) => { if (id === current) e.preventDefault(); else if (id === 'membros' && user.master && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); setEscolher(true); } };
  return (
    <nav className="appmenu" aria-label="Ferramentas">
      {[...FERRAMENTAS, ...(user.master ? [CATALOG] : [])].map(a => {
        const livre = a === CATALOG || pode(user, a.id), icone = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={livre ? a.d : 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11'} /></svg>;
        return livre
          ? <a key={a.id} href={a.href} className={`${a.id}${a.id === current ? ' on' : ''}`} aria-current={a.id === current ? 'page' : undefined} onClick={e => clicar(e, a.id)}>{icone}{a.nome}</a>
          : <span key={a.id} role="link" aria-disabled="true" title={`${a.nome}: não liberado para a sua conta. Fale com o administrador.`}>{icone}{a.nome}</span>;
      })}
      {escolher && <EscolherArea onClose={() => setEscolher(false)} />}
    </nav>
  );
}
