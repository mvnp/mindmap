'use client';
// O quadro: uma coluna por etapa, com os cards arrastáveis entre elas (no toque e no teclado, use "Mover para" dentro do card).
import { useState } from 'react';
import { corPrioridade, corTag, doisNomes, iniciais } from '@/lib/kanban-core';
import { dataBR } from '../roadmap/Calendar';

const TIPO = 'text/x-kanban-card';
export const Icone = ({ d, cor, size = 16 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor || 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
export const CLIPE = 'M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8';
export const RELOGIO = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2';
export const ELO = 'M10 14a4 4 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1';
export const FERRAMENTA = { mapa: 'Mindmap', roadmap: 'Roadmap' };   // origem do card
const LAPIS = 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4';

export const Prioridade = ({ p }) => <span className="kb-prio" style={{ background: corPrioridade(p) }}>{p}</span>;
export const Avatar = ({ nome }) => <span className={`kb-avatar${nome ? '' : ' vazio'}`} aria-hidden>{nome ? iniciais(nome) : '?'}</span>;

// ordem: '' (manual) | 'desc' | 'asc' (por criação; só muda a forma de ver)
const ORDEM = { '': ['Ordenar por data de criação', '⇅'], desc: ['Mais recentes primeiro. Clique para inverter', '↓'], asc: ['Mais antigos primeiro. Clique para voltar à ordem manual', '↑'] };

// colunas: [{ key, nome, cor, d, cards (visíveis), total }] · onMove(id, etapa, antesDe | null)
export default function Board({ colunas, pode, tagsAbertas, onTags, ordem, onOrdem, onOpen, onEdit, onNew, onMove }) {
  const [drag, setDrag] = useState(null);     // id do card arrastado
  const [alvo, setAlvo] = useState(null);     // { col, antes } onde ele vai cair
  const fim = () => { setDrag(null); setAlvo(null); };

  // posição = primeiro card (fora o arrastado) com o meio abaixo do ponteiro
  const antesDe = (e, id) => {
    const c = [...e.currentTarget.querySelectorAll('.kb-card')].find(el => { const r = el.getBoundingClientRect(); return Number(el.dataset.id) !== id && e.clientY < r.top + r.height / 2; });
    return c ? Number(c.dataset.id) : null;
  };
  const solta = col => (pode ? {
    onDragOver: e => {
      if (!e.dataTransfer.types.includes(TIPO)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      const antes = antesDe(e, drag);
      if (alvo?.col !== col || alvo.antes !== antes) setAlvo({ col, antes });
    },
    onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo(null); },
    onDrop: e => {
      const id = Number(e.dataTransfer.getData(TIPO)), antes = antesDe(e, id); fim();
      if (!id) return;
      e.preventDefault(); onMove(id, col, antes);
    },
  } : {});

  const card = c => (   // <div>, não <button>: o Firefox não arrasta botões
    <div key={c.id} data-id={c.id} role="button" tabIndex={0} aria-label={`${c.titulo}. Prioridade ${c.prioridade}. ${c.responsavel ? `Responsável: ${c.responsavel}` : 'Sem responsável'}`}
      className={`kb-card${drag === c.id ? ' arrastando' : ''}`} style={{ '--p': corPrioridade(c.prioridade) }} draggable={pode}
      onDragStart={e => { e.dataTransfer.setData(TIPO, String(c.id)); e.dataTransfer.effectAllowed = 'move'; setDrag(c.id); }} onDragEnd={fim}
      onClick={() => onOpen(c.id)} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(c.id); } }}>
      {c.tags.length > 0 && (
        <button type="button" className={`kb-tags${tagsAbertas ? ' abertas' : ''}`} aria-label={`Tags: ${c.tags.join(', ')}`} title={tagsAbertas ? 'Clique para recolher as tags' : `${c.tags.join(', ')} (clique para mostrar os nomes)`}
          onClick={e => { e.stopPropagation(); onTags(); }}>{c.tags.map(t => <span key={t} style={{ background: corTag(t) }}>{tagsAbertas && t}</span>)}</button>
      )}
      <strong>{c.titulo}</strong>
      {c.previa && <p>{c.previa}</p>}
      <footer>
        <Prioridade p={c.prioridade} />
        {c.origem && <span title={`Vinculado ao ${FERRAMENTA[c.origem]}`}><Icone d={ELO} size={13} /> {FERRAMENTA[c.origem]}</span>}
        {c.anexos > 0 && <span title={`${c.anexos} anexo(s)`}><Icone d={CLIPE} size={13} /> {c.anexos}</span>}
        {c.data_vencimento && <span title="Vencimento"><Icone d={RELOGIO} size={13} /> {dataBR(c.data_vencimento)}</span>}
        <span className="kb-resp" title={c.responsavel || 'Sem responsável'}><Avatar nome={c.responsavel} />{c.responsavel && <em>{doisNomes(c.responsavel)}</em>}</span>
        {pode && <button type="button" className="kb-lapis" title="Editar" aria-label={`Editar “${c.titulo}”`} onClick={e => { e.stopPropagation(); onEdit(c.id); }}><Icone d={LAPIS} size={14} /></button>}
      </footer>
    </div>
  );
  const marca = <div key="marca" className="kb-marca" />;

  return (
    <div className="kb-board">
      {colunas.map(col => {
        const aqui = alvo?.col === col.key, o = ordem[col.key] || '';
        return (
          <section key={col.key} className={`kb-col${aqui ? ' sobre' : ''}`} style={{ '--c': col.cor }} aria-label={`${col.nome}: ${col.cards.length} card(s)`} {...solta(col.key)}>
            <header>
              <Icone d={col.d} cor={col.cor} /><h2>{col.nome}</h2><small>{col.cards.length === col.total ? col.total : `${col.cards.length} de ${col.total}`}</small>
              <button type="button" className={`icon${o ? ' on' : ''}`} title={ORDEM[o][0]} aria-label={`${col.nome}: ${ORDEM[o][0]}`} onClick={() => onOrdem(col.key)}>{ORDEM[o][1]}</button>
              {pode && <button type="button" className="icon" title={`Novo card em ${col.nome}`} aria-label={`Novo card em ${col.nome}`} onClick={() => onNew(col.key)}>＋</button>}
            </header>
            <div className="kb-lista">
              {col.cards.flatMap(c => (aqui && alvo.antes === c.id ? [marca, card(c)] : [card(c)]))}
              {aqui && alvo.antes === null && marca}
              {!col.cards.length && !aqui && <p className="kb-vazia">{pode ? 'Arraste um card para cá' : 'Nenhum card'}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
