'use client';
// Produtos: a oferta que o aluno vê na página do curso bloqueado e a tela do modo Editar, com cada oferta como ela vai aparecer.
import { useEffect, useState } from 'react';
import { IMAGENS, acessoTexto, diaBR, precoDe, reais } from '@/lib/membros-core';
import Icone from './Icone';
import { Ferramentas, arquivo } from './Pecas';

// junta os dois lados: cada curso ganha os seus produtos e cada produto, os cursos que libera
export function comProdutos(arvore, produtos) {
  const cursos = new Map(arvore.flatMap(p => p.cursos).map(c => [c.id, c]));
  const l = produtos.map(p => ({ ...p, itens: p.cursos.map(id => cursos.get(id)).filter(Boolean).map(({ id, titulo, tipo, liberado }) => ({ id, titulo, tipo, liberado })) }));
  return { produtos: l, arvore: arvore.map(p => ({ ...p, cursos: p.cursos.map(c => ({ ...c, produtos: l.filter(x => x.cursos.includes(c.id)) })) })) };
}
export const aVenda = c => c.produtos.filter(p => p.ativo);
export const menorPreco = c => Math.min(...aVenda(c).map(p => precoDe(p).final));

// 0 até a página montar: o relógio do servidor e o do navegador não são o mesmo
function useAgora() {
  const [t, setT] = useState(0);
  useEffect(() => { setT(Date.now()); const i = setInterval(() => setT(Date.now()), 30000); return () => clearInterval(i); }, []);
  return t;
}
const falta = ms => { const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24), p = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`; return d ? p(d, 'dia') : h ? p(h, 'hora') : p(m, 'minuto'); };
const fimBR = f => `${diaBR(f)} às ${f.slice(11)}`;

export function Preco({ p }) {
  const agora = useAgora(), v = precoDe(p, agora || undefined);
  return (
    <div className="mb-preco">
      {v.vale && <span><s>{reais(v.cheio)}</s>{v.pct > 0 && <em>{v.pct}% de desconto</em>}</span>}
      <strong>{reais(v.final)}</strong>
      {p.condicao && !v.venceu && <span>{p.condicao}</span>}
      {v.fim && <small>Oferta até {fimBR(p.oferta_fim)}{agora > 0 && <b> · termina em {falta(v.fim - agora)}</b>}</small>}
    </div>
  );
}

// previa: no modo Editar, sem marcar o que a pessoa já tem
export function Oferta({ p, previa }) {
  return (
    <article className="mb-oferta">
      <div className="mb-oferta-i">{p.headline ? <img src={arquivo(p.headline)} alt="" loading="lazy" /> : <span aria-hidden>{p.titulo.slice(0, 1).toUpperCase()}</span>}{p.selo && <i>{p.selo}</i>}</div>
      <div className="mb-oferta-c">
        <h3>{p.titulo}</h3>{p.resumo && <p>{p.resumo}</p>}
        {p.itens.length > 1 && <ul aria-label="O que está incluído">{p.itens.map(c => <li key={c.id}><Icone n="certo" t={16} /> {c.titulo}{!previa && c.liberado && <small> (você já tem)</small>}</li>)}</ul>}
        {p.caracteristicas?.length > 0 && <ul aria-label="Características">{p.caracteristicas.map((c, i) => <li key={i}><Icone n="certo" t={16} /> {c.valor ? <span>{c.nome}: {c.valor}</span> : c.nome}</li>)}</ul>}
        {p.descricao && <details><summary>Mais detalhes</summary><p className="mb-texto">{p.descricao}</p></details>}
        <Preco p={p} />
        <small>{acessoTexto(p.acesso_dias)}{p.garantia_dias > 0 && ` · Garantia de ${p.garantia_dias} ${p.garantia_dias === 1 ? 'dia' : 'dias'}`}</small>
        <div className="mb-oferta-a">
          {p.checkout && <a className="mb-btn cor" href={p.checkout} target="_blank" rel="noopener noreferrer">Comprar</a>}
          {p.landing && <a className="mb-btn" href={p.landing} target="_blank" rel="noopener noreferrer">Saiba mais</a>}
        </div>
      </div>
    </article>
  );
}

export default function Produtos({ produtos, acoes }) {
  return (
    <main className="mb-edicao">
      <div className="mb-ed-topo"><div><h1>Produtos</h1><p>O que está à venda aparece para o aluno na página do curso que ele ainda não tem. Depois da venda, registre a compra em Alunos: os cursos e o prazo entram sozinhos. Para mostrar um produto numa landing page, use o botão Produtos, no editor da página.</p></div>
        <button type="button" className="mb-btn cor" onClick={() => acoes.novo('produto')}><Icone n="mais" t={16} /> Novo produto</button></div>
      {!produtos.length && <p className="mb-vazio">Nenhum produto ainda. Crie um aqui ou use “Criar produto” ao lado de um curso, que já traz os textos e as capas dele.</p>}
      <div className="mb-prods">
        {produtos.map((p, i) => {
          const v = precoDe(p), avisos = [!p.itens.length && 'Sem curso: não aparece para ninguém.', v.venceu && `A oferta terminou em ${fimBR(p.oferta_fim)}: está pelo valor cheio. Confira se o checkout cobra o mesmo.`, p.ativo && !p.headline && 'Sem capa da headline.'].filter(Boolean);
          const baixar = ['feed', 'story'].filter(k => p[k]);
          return (
            <section key={p.id} className={p.ativo ? '' : 'off'} aria-label={`Produto ${p.titulo}`}>
              <header><span className={`mb-sit${p.ativo ? ' ok' : ''}`}>{p.ativo ? 'À venda' : 'Inativo'}</span><Ferramentas deitado acoes={acoes} nivel="produto" item={p} i={i} n={produtos.length} /></header>
              <Oferta p={p} previa />
              {p.itens.length === 1 && <small>Libera: {p.itens[0].titulo}</small>}
              {avisos.map(a => <small key={a} className="aviso">{a}</small>)}
              {baixar.length > 0 && <small>Baixar capa: {baixar.map((k, n) => <span key={k}>{n > 0 && ' · '}<a href={arquivo(p[k], '?dl=1')}>{IMAGENS[k][0]}</a></span>)}</small>}
            </section>
          );
        })}
      </div>
    </main>
  );
}
