'use client';
// Curso em que a pessoa não está matriculada (ou cujo prazo acabou): apresentação e as ofertas que o liberam.
import Link from 'next/link';
import { TIPOS_CURSO, diaBR, reais } from '@/lib/membros-core';
import Icone from './Icone';
import { CardCurso } from './Inicio';
import { Banner, Linha } from './Pecas';
import { Oferta, aVenda, menorPreco } from './Produtos';
import { useMembros } from './Shell';

export default function Vitrine({ curso: c, arvore }) {
  const { base } = useMembros(), outros = arvore.flatMap(p => p.cursos).filter(x => x.id !== c.id), ofertas = aVenda(c), uma = ofertas.length === 1 && ofertas[0];
  return (
    <main className="mb-vitrine">
      <Banner imagem={c.headline || c.capa} alto>
        <Link className="mb-voltar" href={base}><Icone n="volta" t={16} /> Voltar</Link>
        <h1>{c.titulo}</h1>{c.resumo && <p>{c.resumo}</p>}
        <div className="mb-meta"><span>{c.ano}</span>{c.nivel && <i>{c.nivel}</i>}<span>{TIPOS_CURSO[c.tipo]}</span></div>
        {c.ate && <p className="mb-venceu">Seu acesso terminou em {diaBR(c.ate)}. O seu progresso continua guardado.</p>}
        <div className="mb-acoes">{ofertas.length ? <a className="mb-btn claro" {...(uma ? { href: uma.checkout, target: '_blank', rel: 'noopener noreferrer' } : { href: '#ofertas' })}><Icone n="cadeado" t={16} /> Quero ter acesso · {uma ? '' : 'a partir de '}{reais(menorPreco(c))}</a> : c.link_compra ? <a className="mb-btn claro" href={c.link_compra} target="_blank" rel="noopener noreferrer"><Icone n="cadeado" t={16} /> Quero ter acesso</a> : <span className="mb-trava"><Icone n="cadeado" t={16} /> Conteúdo exclusivo. Fale com o professor para ter acesso.</span>}</div>
      </Banner>
      {ofertas.length > 0 && <section id="ofertas" className="mb-ofertas"><h2>{uma ? 'Garanta o seu acesso' : 'Escolha como ter acesso'}</h2><div>{ofertas.map(p => <Oferta key={p.id} p={p} />)}</div></section>}
      {(c.descricao || c.instrutor) && <div className="mb-corpo um"><Sobre c={c} temas={c.hashtags} /></div>}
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
