'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { andamento, retomar } from '@/lib/membros-core';
import { Banner, Barrinha } from './Pecas';
import Conteudo from './Conteudo';
import Icone from './Icone';
import { Sobre } from './Vitrine';

export default function Curso({ curso }) {
  const router = useRouter();
  const modulos = curso.categorias.flatMap(c => c.modulos).filter(m => !m.bloqueado);
  const aulas = modulos.flatMap(m => m.aulas), atual = retomar(aulas), p = andamento(aulas);
  const [aberto, setAberto] = useState(() => modulos.find(m => m.aulas.includes(atual))?.id);
  return (
    <main>
      <Banner imagem={curso.headline || curso.capa}>
        <h1>{curso.titulo}</h1>
        {curso.resumo && <p>{curso.resumo}</p>}
        {atual && <>
          <div className="mb-acoes"><Link className="mb-btn claro" href={atual.url + '#assistir'}><Icone n="play" t={18} /> {p.visto ? 'Continuar' : 'Começar'}</Link></div>
          <div className="mb-banner-p"><Barrinha pct={p.pct} /><small>{p.pct}% concluído</small></div>
        </>}
      </Banner>
      <div className="mb-curso-app">
        {curso.categorias.map(c => <Conteudo key={c.id} titulo={c.titulo} categoria={c} aberto={aberto} setAberto={setAberto} ir={a => router.push(a.url)} />)}
        {!modulos.length && <p className="mb-vazio">Ainda não há módulos disponíveis.</p>}
        <Sobre c={curso} temas={curso.hashtags} />
      </div>
    </main>
  );
}
