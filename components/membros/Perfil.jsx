'use client';
// Perfil do aluno: conta, números, de onde continuar e o tema.
import Link from 'next/link';
import { andamento, diaBR, duracaoCurta, retomar } from '@/lib/membros-core';
import { Barrinha, arquivo } from './Pecas';
import { iniciais, useMembros } from './Shell';

export default function Perfil({ arvore }) {
  const { user, base, tema, setTema } = useMembros();
  const meus = arvore.flatMap(p => p.cursos).filter(c => c.liberado), modulos = meus.flatMap(c => c.categorias.flatMap(g => g.modulos.filter(m => !m.bloqueado).map(m => ({ ...m, curso: c }))));
  const aulas = modulos.flatMap(m => m.aulas), geral = andamento(aulas), visto = aulas.reduce((s, a) => s + a.parte * a.duracao, 0);
  const andando = modulos.map(m => ({ ...m, a: andamento(m.aulas) })).filter(m => m.a.visto && m.a.feitas < m.a.total).sort((x, y) => y.a.visto.localeCompare(x.a.visto)).slice(0, 5);
  const numeros = [[meus.length, meus.length === 1 ? 'curso liberado' : 'cursos liberados'], [`${geral.feitas}/${geral.total}`, 'aulas concluídas'], [`${geral.pct}%`, 'do conteúdo concluído'], [visto >= 30 ? duracaoCurta(visto) : '0min', 'de vídeo assistido']];
  return (
    <main className="mb-pagina mb-perfil">
      <header className="mb-painel"><span className="mb-avatar">{iniciais(user.nome)}</span><div><h1>{`${user.nome} ${user.sobrenome}`.trim()}</h1><p>{user.email}</p></div></header>
      <dl className="mb-numeros">{numeros.map(([n, t]) => <div key={t} className="mb-painel"><dd>{n}</dd><dt>{t}</dt></div>)}</dl>
      <section className="mb-painel"><h2>Continue assistindo</h2>
        {!andando.length && <p className="mb-vazio">Nenhum módulo em andamento. <Link href={base}>Escolha por onde começar</Link>.</p>}
        {andando.map(m => <Link key={m.id} className="mb-segue" href={`${retomar(m.aulas).url}#assistir`}><span>{(m.headline || m.capa) && <img src={arquivo(m.headline || m.capa)} alt="" />}</span><div><b>{m.titulo}</b><small>{m.curso.titulo} · {retomar(m.aulas).titulo}</small><Barrinha pct={m.a.pct} /></div><em>{m.a.pct}%</em></Link>)}
      </section>
      {meus.some(c => c.ate) && <section className="mb-painel"><h2>Prazo de acesso</h2><ul className="mb-prazos">{meus.filter(c => c.ate).map(c => <li key={c.id}><Link href={c.url}>{c.titulo}</Link><span>até {diaBR(c.ate)}</span></li>)}</ul></section>}
      <section className="mb-painel"><h2>Tema</h2><div className="mb-modo" role="group" aria-label="Tema">{[['escuro', 'Escuro'], ['claro', 'Claro']].map(([k, t]) => <button key={k} type="button" aria-pressed={tema === k} onClick={() => setTema(k)}>{t}</button>)}</div></section>
    </main>
  );
}
