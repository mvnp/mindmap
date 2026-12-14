'use client';
// Peças das telas: banner, linha de cards, card e os botões do modo Editar.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Icone from './Icone';

export const arquivo = (id, q = '') => `/api/membros/arquivos/${id}${q}`;

export function Banner({ imagem, alto, children }) {
  return (
    <section className={`mb-banner${alto ? ' alto' : ''}`}>
      {imagem && <img src={arquivo(imagem)} alt="" />}
      <div className="mb-banner-s" /><div className="mb-banner-c">{children}</div>
    </section>
  );
}
export const Barrinha = ({ pct }) => <span className="mb-pct" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Concluído"><span style={{ width: `${pct}%` }} /></span>;

// formato: '3:4' | '9:16' · href vazio = sem clique · ferr: botões do modo Editar
export function Card({ titulo, capa, formato, href, bloqueado, inativo, novo, pct, sub, ferr }) {
  const dentro = (
    <>
      {capa ? <img src={arquivo(capa)} alt="" loading="lazy" /> : <span className="mb-sem-capa" aria-hidden>{titulo.slice(0, 1).toUpperCase()}</span>}
      <span className="mb-card-s" />
      {novo && !bloqueado && <span className="mb-novo">Novo</span>}
      {bloqueado && <span className="mb-cadeado" title={inativo ? 'Indisponível no momento' : 'Você ainda não tem acesso'}><Icone n="cadeado" t={26} /></span>}
      <span className="mb-card-t">{sub && <small>{sub}</small>}<b>{titulo}</b>{pct !== undefined && !bloqueado && <Barrinha pct={pct} />}</span>
    </>
  );
  const classe = `mb-card${formato === '9:16' ? ' alto' : ''}${bloqueado ? ' off' : ''}`;
  return (
    <div className="mb-cel">
      {href ? <Link className={classe} href={href}>{dentro}</Link> : <div className={classe}>{dentro}</div>}
      {ferr}
    </div>
  );
}
export const CardNovo = ({ formato, rotulo, onClick }) => <div className="mb-cel"><button type="button" className={`mb-card mb-card-novo${formato === '9:16' ? ' alto' : ''}`} onClick={onClick}><Icone n="mais" t={28} /><b>{rotulo}</b></button></div>;

// grade: no aplicativo, os cards ficam lado a lado em vez de rolar para o lado
export function Linha({ titulo, acima, sub, href, ferr, grade, children }) {
  const trilho = useRef(null), [esq, setEsq] = useState(false), [dir, setDir] = useState(false);
  useEffect(() => {
    const el = trilho.current, medir = () => { setEsq(el.scrollLeft > 4); setDir(el.scrollLeft + el.clientWidth < el.scrollWidth - 4); };
    const o = new ResizeObserver(medir); o.observe(el); el.addEventListener('scroll', medir, { passive: true }); medir();
    return () => { o.disconnect(); el.removeEventListener('scroll', medir); };
  }, [children]);
  const rolar = d => trilho.current.scrollBy({ left: d * trilho.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <section className="mb-linha">
      <div className="mb-linha-h">{acima && <small className="mb-acima">{acima}</small>}<h2>{href ? <Link href={href}>{titulo}<Icone n="dir" t={15} /></Link> : titulo}</h2>{sub && <small>{sub}</small>}{ferr}</div>
      <div className="mb-vista">
        {esq && <button type="button" className="mb-seta" aria-label="Voltar a linha" onClick={() => rolar(-1)}><Icone n="esq" t={24} /></button>}
        <div className={`mb-trilho${grade ? ' grade' : ''}`} ref={trilho}>{children}</div>
        {dir && <button type="button" className="mb-seta dir" aria-label="Avançar a linha" onClick={() => rolar(1)}><Icone n="dir" t={24} /></button>}
      </div>
    </section>
  );
}

// botões de um item no modo Editar. acoes: de Tela.jsx · i/n: posição entre os irmãos · deitado: esquerda/direita em vez de cima/baixo
export function Ferramentas({ acoes, nivel, item, i, n, deitado }) {
  const t = item.titulo, produto = nivel === 'produto', [a, b] = deitado ? ['a esquerda', 'a direita'] : ['cima', 'baixo'];
  return (
    <span className="mb-ferr" role="group" aria-label={`Editar ${t}`}>
      {n > 1 && <><button type="button" disabled={!i || acoes.ocupado} title={`Mover para ${a}`} aria-label={`Mover ${t} para ${a}`} onClick={() => acoes.mover(nivel, item, -1)}><Icone n={deitado ? 'esq' : 'baixo'} t={15} className={deitado ? '' : 'vira'} /></button>
        <button type="button" disabled={i >= n - 1 || acoes.ocupado} title={`Mover para ${b}`} aria-label={`Mover ${t} para ${b}`} onClick={() => acoes.mover(nivel, item, 1)}><Icone n={deitado ? 'dir' : 'baixo'} t={15} /></button></>}
      {'ativo' in item && <button type="button" disabled={acoes.ocupado} className={item.ativo ? '' : 'on'} title={produto ? (item.ativo ? 'À venda: clique para tirar da venda' : 'Inativo: clique para pôr à venda') : item.ativo ? 'Ativo: clique para bloquear (cinza, com cadeado)' : 'Inativo: clique para ativar'} aria-label={`${item.ativo ? 'Desativar' : 'Ativar'} ${t}`} onClick={() => acoes.ativar(nivel, item)}><Icone n={item.ativo ? 'aberto' : 'cadeado'} t={15} /></button>}
      <button type="button" title="Editar" aria-label={`Editar ${t}`} onClick={() => acoes.editar(nivel, item)}><Icone n="lapis" t={15} /></button>
      <button type="button" disabled={acoes.ocupado} title={produto ? 'Clonar (a cópia nasce inativa)' : 'Clonar com tudo o que há dentro'} aria-label={`Clonar ${t}`} onClick={() => acoes.clonar(nivel, item)}><Icone n="clonar" t={15} /></button>
      <button type="button" className="del" title="Excluir" aria-label={`Excluir ${t}`} onClick={() => acoes.excluir(nivel, item)}><Icone n="lixo" t={15} /></button>
    </span>
  );
}
