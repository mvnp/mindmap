'use client';
// Curso em que a pessoa não está matriculada: apresentação e o link para conseguir o acesso.
import Link from 'next/link';
import { TIPOS_CURSO } from '@/lib/membros-core';
import Icone from './Icone';
import { CardCurso } from './Inicio';
import { Banner, Linha } from './Pecas';

export default function Vitrine({ projeto, curso: c, arvore }) {
  const outros = arvore.flatMap(p => p.cursos).filter(x => x.id !== c.id);
  return (
    <main className="mb-vitrine">
      <Banner imagem={c.capa} alto>
        <Link className="mb-voltar" href="/membros"><Icone n="volta" t={16} /> Voltar</Link>
        <span className="mb-sobre">{projeto.titulo}</span><h1>{c.titulo}</h1>{c.resumo && <p>{c.resumo}</p>}
        <div className="mb-meta"><span>{c.ano}</span>{c.nivel && <i>{c.nivel}</i>}<span>{TIPOS_CURSO[c.tipo]}</span></div>
        <div className="mb-acoes">{c.link_compra ? <a className="mb-btn claro" href={c.link_compra} target="_blank" rel="noopener noreferrer"><Icone n="cadeado" t={16} /> Quero ter acesso</a> : <span className="mb-trava"><Icone n="cadeado" t={16} /> Conteúdo exclusivo. Fale com o administrador para ter acesso.</span>}</div>
      </Banner>
      {(c.descricao || c.instrutor) && <div className="mb-corpo um"><Sobre c={c} /></div>}
      {outros.length > 0 && <div className="mb-linhas"><Linha titulo="Mais como este">{outros.map(x => <CardCurso key={x.id} c={x} />)}</Linha></div>}
    </main>
  );
}

// "Sobre o curso" · temas: hashtags do módulo aberto
export function Sobre({ c, temas = [] }) {
  const dados = [['Instrutor(a)', c.instrutor], ['Nível', c.nivel], ['Temas', temas.join(', ')]].filter(([, v]) => v);
  if (!c.descricao && !dados.length) return null;
  return (
    <section className="mb-painel"><h2>{c.tipo === 'mentoria' ? 'Sobre a mentoria' : 'Sobre o curso'}</h2>
      {c.descricao && <p className="mb-texto">{c.descricao}</p>}
      {dados.length > 0 && <dl>{dados.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </section>
  );
}
