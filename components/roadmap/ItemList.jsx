'use client';
// Roadmaps do projeto em lista. Na coluna "Ordem" vale a ordem manual: arraste as linhas (ou use ↑ ↓ na alça) e ela é gravada na hora.
// As outras colunas só mudam a forma de ver.
import { useEffect, useRef, useState } from 'react';
import { dataBR } from './Calendar';
import { Nota } from './Directives';
import { SeloKanban } from '../kanban/Envio';

const COLS = [['ordem', 'Ordem', 'w-o'], ['titulo', 'Título', ''], ['categoria', 'Categoria', 'w-c'], ['formato', 'Formato', 'w-f'], ['data', 'Data', 'w-dt'], ['nota', 'Nota', 'w-n'], ['upd', 'Atualizado', 'w-d']];
// numeric: "2. XSS" vem antes de "10. SSRF"
const cmp = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
const dia = s => new Date(`${s.replace(' ', 'T')}Z`).toLocaleDateString('pt-BR');   // o banco guarda em UTC
const move = (ids, id, to) => { const l = ids.filter(x => x !== id); l.splice(to, 0, id); return l; };

// onReorder(ids): recebe todos os ids na ordem nova; sem ele, a lista não muda de ordem
export default function ItemList({ itens, vinculos, cat, disabled, onOpen, onReorder }) {
  const [ord, setOrd] = useState({ k: 'ordem', dir: 1 });
  const [drag, setDrag] = useState(null);       // { id, ids } enquanto arrasta: a lista já aparece na ordem nova
  const body = useRef(null), stop = useRef(null), moved = useRef(false);
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => { if (disabled) stop.current?.(); }, [disabled]);   // a IA começou a trabalhar: solta sem gravar

  const val = (i, k) => (k === 'categoria' ? cat(i.categoria_id)?.nome : k === 'upd' ? i.updated_at : i[k]) ?? '';
  const manual = ord.k === 'ordem' && ord.dir > 0, can = manual && !disabled && !!onReorder && itens.length > 1;   // sem onReorder (somente leitura) a ordem é fixa
  const list = drag ? drag.ids.map(id => itens.find(i => i.id === id)).filter(Boolean)
    : ord.k === 'ordem' ? (ord.dir > 0 ? itens : [...itens].reverse())
    : [...itens].sort((a, b) => {
      const x = val(a, ord.k), y = val(b, ord.k);
      if ((x === '') !== (y === '')) return x === '' ? 1 : -1;   // vazios sempre no fim
      return ord.dir * (ord.k === 'nota' ? x - y : cmp(x, y)) || cmp(a.titulo, b.titulo) || a.id - b.id;
    });
  // nota e atualização começam pelo maior
  const sort = k => setOrd(o => ({ k, dir: o.k === k ? -o.dir : k === 'nota' || k === 'upd' ? -1 : 1 }));

  const down = (e, id) => {
    moved.current = false;
    // mouse: a linha inteira arrasta; toque: só a alça (o resto rola a página)
    if (!can || e.button !== 0 || (e.pointerType !== 'mouse' && !e.target.closest('.grip'))) return;
    const y0 = e.clientY, pointer = e.pointerId, main = body.current.closest('.rm-main'), start = itens.map(i => i.id);
    let ids = start, y = y0, raf = 0;
    const place = () => {   // posição = quantas OUTRAS linhas têm o meio acima do ponteiro
      const rows = [...body.current.children].filter(r => Number(r.dataset.id) !== id);
      const to = rows.filter(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length;
      if (ids.indexOf(id) !== to) { ids = move(ids, id, to); setDrag({ id, ids }); }
    };
    const tick = () => {    // perto das bordas, a página rola sozinha
      const b = main.getBoundingClientRect(), v = y < b.top + 60 ? -10 : y > b.bottom - 60 ? 10 : 0;
      if (v) { main.scrollTop += v; place(); }
      raf = requestAnimationFrame(tick);
    };
    const onMove = ev => {
      if (ev.pointerId !== pointer) return;
      y = ev.clientY;
      if (!moved.current) { if (Math.abs(y - y0) < 5) return; moved.current = true; setDrag({ id, ids }); raf = requestAnimationFrame(tick); }
      ev.preventDefault(); place();
    };
    const end = () => {
      cancelAnimationFrame(raf); stop.current = null; setDrag(null);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', end); window.removeEventListener('keydown', key);
    };
    const up = ev => { if (ev.pointerId !== pointer) return; end(); if (ids.some((x, k) => x !== start[k])) onReorder(ids); };
    const key = ev => { if (ev.key === 'Escape') end(); };
    stop.current?.(); stop.current = end;
    window.addEventListener('pointermove', onMove, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', end); window.addEventListener('keydown', key);
  };
  const open = id => { if (moved.current) { moved.current = false; return; } if (!disabled) onOpen(id); };   // o clique que encerra o arraste não abre
  const arrows = (e, i, k) => {
    const to = e.key === 'ArrowUp' ? k - 1 : e.key === 'ArrowDown' ? k + 1 : -1;
    if (!can || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (to >= 0 && to < itens.length) onReorder(move(itens.map(x => x.id), i.id, to));
  };
  return (
    <div className={`rm-list${can ? ' can' : ''}${drag ? ' dragging' : ''}`}>
      <table>
        <thead><tr>{COLS.map(([k, n, w]) => (
          <th key={k} scope="col" className={w} aria-sort={ord.k === k ? (ord.dir > 0 ? 'ascending' : 'descending') : undefined}>
            <button type="button" title={k === 'ordem' ? 'Ordem manual: arraste as linhas para mudar' : undefined} onClick={() => sort(k)}>{n}{ord.k === k && (ord.dir > 0 ? ' ↑' : ' ↓')}</button>
          </th>
        ))}</tr></thead>
        <tbody ref={body}>{list.map((i, k) => {
          const c = cat(i.categoria_id), pos = manual ? k + 1 : itens.indexOf(i) + 1;
          return (
            <tr key={i.id} data-id={i.id} className={drag?.id === i.id ? 'held' : ''} onPointerDown={e => down(e, i.id)} onClick={() => open(i.id)}>
              <td className="o"><button type="button" className="grip" disabled={!can} aria-label={`Mover “${i.titulo}”, posição ${pos}. Use as setas para cima e para baixo`}
                title={can ? 'Arraste para mudar a ordem (ou use ↑ ↓)' : manual ? undefined : 'Clique na coluna Ordem para poder arrastar'} onClick={e => e.stopPropagation()} onKeyDown={e => arrows(e, i, k)}>⠿</button>{pos}</td>
              <td className="t"><button type="button" disabled={disabled} title={i.titulo}>{i.titulo || 'Sem título'}</button> <SeloKanban links={vinculos[i.id]} comNome />{i.resumo && <small title={i.resumo}>{i.resumo}</small>}</td>
              <td className={c ? 'c' : ''} style={c && { '--c': c.cor }}>{c?.nome || '—'}</td>
              <td className="f">{i.formato || '—'}</td>
              <td>{dataBR(i.data) || '—'}</td>
              <td className="n"><Nota n={i.nota} /></td>
              <td className="d" suppressHydrationWarning>{dia(i.updated_at)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
