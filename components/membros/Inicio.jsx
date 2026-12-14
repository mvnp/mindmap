'use client';
// Início: banner, "Cursos e mentorias" e "Continue assistindo". Quem abre várias Academies vê uma linha de cursos para cada. Os módulos, uma categoria por linha, só aparecem na página do curso. Também responde pelos filtros, pela busca e pelas páginas de projeto e curso.
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { TIPOS_CURSO, andamento, duracaoCurta, precoDe, reais, retomar } from '@/lib/membros-core';
import Alunos from './Alunos';
import Icone from './Icone';
import { Banner, Barrinha, Card, CardNovo, Ferramentas, Linha } from './Pecas';
import { useMembros } from './Shell';
import Videos from './Videos';
import Produtos, { aVenda, menorPreco } from './Produtos';

const semAcento = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const aulasDe = curso => curso.categorias.flatMap(g => g.modulos).filter(m => !m.bloqueado).flatMap(m => m.aulas);
// cada módulo com o curso e a categoria a que pertence
const modulosDe = cursos => cursos.flatMap(c => c.categorias.flatMap(g => g.modulos.map(m => ({ ...m, formato: g.formato, curso: c, categoria: g }))));

// bloqueado e à venda, o card mostra o menor preço
export const CardCurso = ({ c, ferr }) => <Card titulo={c.titulo} sub={[c.tipo === 'mentoria' && TIPOS_CURSO.mentoria, !c.liberado && aVenda(c).length > 0 && reais(menorPreco(c))].filter(Boolean).join(' · ')} capa={c.capa} formato={c.formato} href={c.url} bloqueado={!c.liberado} pct={c.liberado ? andamento(aulasDe(c)).pct : undefined} ferr={ferr} />;
// bloqueado: sem clique para o aluno; no modo Editar o master entra para preparar as aulas
export const CardModulo = ({ m, editar, ferr }) => <Card titulo={m.titulo} capa={m.capa} formato={m.formato} href={editar || !m.bloqueado ? m.url : null} bloqueado={m.bloqueado} inativo novo={m.novo} pct={andamento(m.aulas).pct} ferr={ferr} />;
const Grade = ({ titulo, vazio, children }) => <main className="mb-pagina"><h1>{titulo}</h1>{children.length ? <div className="mb-grade">{children}</div> : <p className="mb-vazio">{vazio}</p>}</main>;

// descrição no banner: a longa aparece cortada, com "Ler mais"
function Descricao({ t }) {
  const [tudo, setTudo] = useState(false), longa = t.length > 220 || t.split('\n').length > 3;
  return <div className="mb-banner-d"><p className={longa && !tudo ? 'corta' : ''}>{t}</p>{longa && <button type="button" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Ler menos' : 'Ler mais'}</button>}</div>;
}

export default function Inicio({ arvore, produtos, onde, editar, acoes, areas }) {
  const { app, user } = useMembros(), sp = useSearchParams(), q = semAcento(sp.get('q')).trim(), filtro = sp.get('filtro');
  const projetos = onde.projeto ? [onde.projeto] : arvore, cursos = onde.curso ? [onde.curso] : projetos.flatMap(p => p.cursos);
  const meus = cursos.filter(c => c.liberado), modulos = modulosDe(meus), abertos = modulos.filter(m => !m.bloqueado);
  const andando = abertos.map(m => ({ ...m, a: andamento(m.aulas) })).filter(m => m.a.visto && m.a.feitas < m.a.total).sort((a, b) => b.a.visto.localeCompare(a.a.visto));

  if (q) {
    const tem = (...t) => t.some(x => semAcento(x).includes(q));
    const cs = cursos.filter(c => tem(c.titulo, c.resumo, c.instrutor, ...c.hashtags)), ms = modulos.filter(m => tem(m.titulo, m.resumo, ...m.hashtags, m.categoria.titulo)), as = abertos.flatMap(m => m.aulas.filter(a => tem(a.titulo)).map(a => ({ ...a, m })));
    return (
      <main className="mb-pagina"><h1>Resultados para “{sp.get('q')}”</h1>
        {!cs.length && !ms.length && !as.length && <p className="mb-vazio">Nada encontrado. Tente outra palavra.</p>}
        {cs.length > 0 && <><h2>Cursos e mentorias</h2><div className="mb-grade">{cs.map(c => <CardCurso key={c.id} c={c} />)}</div></>}
        {ms.length > 0 && <><h2>Módulos</h2><div className="mb-grade">{ms.map(m => <CardModulo key={m.id} m={m} editar={editar} />)}</div></>}
        {as.length > 0 && <><h2>Aulas</h2><ul className="mb-achadas">{as.slice(0, 60).map(a => <li key={a.id}><Link href={a.url}><Icone n={a.concluida ? 'feito' : 'aula'} /><span><b>{a.titulo}</b><small>{a.m.curso.titulo} · {a.m.titulo}</small></span>{a.duracao > 0 && <small>{duracaoCurta(a.duracao)}</small>}</Link></li>)}</ul></>}
      </main>
    );
  }
  if (filtro === 'andamento') return <Grade titulo="Em andamento" vazio="Nenhum módulo em andamento.">{andando.map(m => <CardModulo key={m.id} m={m} />)}</Grade>;
  if (filtro === 'novos') return <Grade titulo="Novidades" vazio="Nenhum módulo novo nos últimos 30 dias.">{abertos.filter(m => m.novo).map(m => <CardModulo key={m.id} m={m} />)}</Grade>;
  if (filtro === 'todos') return <Grade titulo="Todos os cursos" vazio="Nenhum curso cadastrado ainda.">{cursos.map(c => <CardCurso key={c.id} c={c} />)}</Grade>;
  if (editar && filtro === 'produtos') return <Produtos produtos={produtos} acoes={acoes} />;
  if (editar && filtro === 'videos') return <Videos key={areas[0].id} arvore={arvore} />;
  if (editar && filtro === 'alunos') return <Alunos key={areas[0].id} arvore={arvore} produtos={produtos} />;
  if (editar) return <Edicao area={areas[0]} projetos={projetos} curso={onde.curso} raiz={!onde.projeto} acoes={acoes} />;

  const destaque = andando[0] || abertos.find(m => m.aulas.length), aula = destaque && retomar(destaque.aulas);
  // a headline que a Academy preencheu abre a página inicial dela; sem isso, o banner é o da próxima aula
  const dona = !onde.projeto && areas.length === 1 ? areas[0] : null, topo = dona && (dona.titulo || dona.resumo || dona.descricao || dona.headline) ? dona : null;
  // uma categoria por linha. Bloqueada e ainda sem módulos, aparece a capa dela
  const linhas = meus.flatMap(c => c.categorias.filter(g => g.modulos.length || g.bloqueado));
  return (
    <main>
      {topo && (
        <Banner imagem={topo.headline}>
          {topo.categoria && <span className="mb-sobre">{topo.categoria}</span>}<h1>{topo.titulo || topo.nome}</h1>
          {topo.resumo && <p>{topo.resumo}</p>}{topo.descricao && <Descricao t={topo.descricao} />}
          {(aula || cursos.length > 0) && <div className="mb-acoes">{aula && <Link className="mb-btn claro" href={`${aula.url}#assistir`} title={`${destaque.titulo} · ${aula.titulo}`}><Icone n="play" t={16} /> {andando[0] ? 'Continuar' : 'Começar'}</Link>}{cursos.length > 0 && <a className={`mb-btn${aula ? '' : ' claro'}`} href="#cursos">Ver os cursos</a>}</div>}
        </Banner>
      )}
      {!topo && destaque && (
        <Banner imagem={destaque.headline || destaque.capa}>
          <span className="mb-sobre">{destaque.categoria.titulo}</span><h1>{destaque.titulo}</h1>
          {destaque.resumo && <p>{destaque.resumo}</p>}
          <div className="mb-acoes"><Link className="mb-btn claro" href={`${aula.url}#assistir`}><Icone n="play" t={16} /> {andando[0] ? 'Continuar' : 'Começar'}</Link></div>
          {andando[0] && <div className="mb-banner-p"><Barrinha pct={destaque.a.pct} /><small>{destaque.a.pct}% concluído</small></div>}
        </Banner>
      )}
      {!destaque && !linhas.length && !(topo && cursos.length) && <div className="mb-boas"><h1>Boas-vindas!</h1><p>{user.ferramentas.includes('professor') && !areas.some(a => a.gere) ? 'Você ainda não administra nenhuma Academy. Peça ao administrador para criar a sua.' : meus.length ? 'As aulas ainda estão sendo preparadas. Volte em breve.' : cursos.length ? 'Você ainda não tem nenhum curso liberado. Conheça abaixo os que estão disponíveis.' : 'Os cursos liberados para você vão aparecer aqui.'}</p></div>}
      <div className="mb-linhas" id="cursos">
        {!onde.curso && (areas.length > 1 ? areas : [null]).map(a => {
          const dela = a ? arvore.filter(p => p.area === a.id).flatMap(p => p.cursos) : cursos;
          return dela.length > 0 && <Linha key={a?.id ?? 0} grade={app} titulo={a?.nome || 'Cursos e mentorias'} href={a?.url}>{[...dela.filter(c => c.liberado), ...dela.filter(c => !c.liberado)].map(c => <CardCurso key={c.id} c={c} />)}</Linha>;
        })}
        {andando.length > 0 && <Linha titulo="Continue assistindo">{andando.map(m => <CardModulo key={m.id} m={m} />)}</Linha>}
        {onde.curso && linhas.map(g => (
          <Linha key={g.id} titulo={g.titulo} href={g.modulos.length > 1 && !g.bloqueado ? g.url : null}>
            {g.modulos.length ? g.modulos.map(m => <CardModulo key={m.id} m={{ ...m, formato: g.formato }} />) : <Card titulo={g.titulo} capa={g.capa} formato={g.formato} bloqueado inativo />}
          </Linha>
        ))}
      </div>
    </main>
  );
}

// os módulos de uma categoria com os botões de edição, mais o card "Novo módulo"
export const ModulosEd = ({ g, acoes }) => [
  ...g.modulos.map((m, i) => <CardModulo key={m.id} editar m={{ ...m, formato: g.formato }} ferr={<Ferramentas deitado acoes={{ ...acoes, editar: (n, x) => acoes.editar(n, x, g.formato) }} nivel="modulo" item={m} i={i} n={g.modulos.length} />} />),
  <CardNovo key="novo" formato={g.formato} rotulo="Novo módulo" onClick={() => acoes.novo('modulo', g.id, g.formato)} />,
];

// modo Editar: projeto → cursos → categorias → módulos, tudo na mesma página
function Edicao({ area, projetos, curso, raiz, acoes }) {
  return (
    <main className="mb-edicao">
      <div className="mb-ed-topo"><div>{(!area.minha || !area.ativo) && <span className="mb-sobre">{[!area.minha && `${area.nome} · ${area.professores || 'sem professor'}`, !area.ativo && 'Academy inativa: os alunos não veem'].filter(Boolean).join(' · ')}</span>}<h1>Editar conteúdo</h1><p>O que você salva aparece na hora para os alunos matriculados. Enquanto prepara, deixe a categoria ou o módulo inativo.</p></div>{raiz && <div className="mb-ed-acoes"><button type="button" className="mb-btn" onClick={acoes.area}><Icone n="lapis" t={16} /> Editar Academy</button><button type="button" className="mb-btn cor" onClick={() => acoes.novo('projeto')}><Icone n="mais" t={16} /> Novo projeto</button></div>}</div>
      {!projetos.length && <p className="mb-vazio">Comece criando um projeto. Dentro dele ficam os cursos e as mentorias.</p>}
      {projetos.map((p, i) => (
        <section key={p.id} className="mb-ed-p" aria-label={`Projeto ${p.titulo}`}>
          <header><small>Projeto</small><h2>{p.titulo}</h2><Ferramentas acoes={acoes} nivel="projeto" item={p} i={i} n={raiz ? projetos.length : 1} /></header>
          {!curso && <Linha titulo="Cursos e mentorias">
            {[...p.cursos.map((c, k) => <CardCurso key={c.id} c={c} ferr={<Ferramentas deitado acoes={acoes} nivel="curso" item={c} i={k} n={p.cursos.length} />} />), <CardNovo key="novo" rotulo="Novo curso ou mentoria" onClick={() => acoes.novo('curso', p.id)} />]}
          </Linha>}
          {p.cursos.filter(c => !curso || c.id === curso.id).map(c => (
            <div key={c.id} className="mb-ed-c">
              <header><small>{TIPOS_CURSO[c.tipo]}</small><h3><Link href={c.url}>{c.titulo}</Link></h3>
                {curso && <Ferramentas acoes={acoes} nivel="curso" item={c} i={0} n={1} />}
                <button type="button" className="mb-btn fino" onClick={() => acoes.relatorio(c)}><Icone n="grafico" t={15} /> Alunos</button><button type="button" className="mb-btn fino" onClick={() => acoes.novo('categoria', c.id)}><Icone n="mais" t={15} /> Nova categoria</button>
                {c.produtos.map(p => <button key={p.id} type="button" className="mb-btn fino" title={`Editar o produto “${p.titulo}”${p.ativo ? '' : ' (inativo)'}`} onClick={() => acoes.editar('produto', p)}><Icone n="etiqueta" t={15} /> {p.cursos.length > 1 ? `${p.titulo}: ` : ''}{p.ativo ? reais(precoDe(p).final) : 'Produto inativo'}</button>)}
                <button type="button" className="mb-btn fino" onClick={() => acoes.novo('produto', c.id)}><Icone n="etiqueta" t={15} /> Criar produto</button></header>
              {!c.categorias.length && <p className="mb-vazio">Nenhuma categoria ainda. Cada uma vira uma linha na página do aluno.</p>}
              {c.categorias.map((g, j) => <Linha key={g.id} acima="Módulos" titulo={g.titulo} href={g.url} sub={g.ativo ? '' : 'Inativa'} ferr={<Ferramentas acoes={acoes} nivel="categoria" item={g} i={j} n={c.categorias.length} />}>{ModulosEd({ g, acoes })}</Linha>)}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
