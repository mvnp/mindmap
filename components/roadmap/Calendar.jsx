'use client';
// Calendário do mês: cada roadmap pode ter uma data. Arraste da lista "Sem data" para um dia, de um dia para outro ou de volta.
// Clicar no dia abre a agenda dele, que faz o mesmo sem arrastar (toque e teclado).
import { useEffect, useState } from 'react';
import { VoiceField } from '../Voice';
import { Modal } from './Modals';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MAX = 4;   // roadmaps visíveis em cada dia
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hojeIso = () => iso(new Date());
export const dataBR = s => (s ? s.split('-').reverse().join('/') : '');
const fmt = (s, o) => new Date(`${s}T12:00:00`).toLocaleDateString('pt-BR', o);
const busca = (itens, q) => { const t = q.trim().toLowerCase(); return t ? itens.filter(i => `${i.titulo} ${i.resumo}`.toLowerCase().includes(t)) : itens; };

// campo de data: só avisa quando a data está completa (digitar o ano passa por 0002, 0020…)
export function DateField({ value, onChange, ...rest }) {
  const [v, setV] = useState(value || '');
  useEffect(() => setV(value || ''), [value]);
  return <input type="date" min="2000-01-01" max="2100-12-31" {...rest} value={v} onBlur={() => setV(value || '')}
    onChange={e => { const x = e.target.value; setV(x); if (!x || (x >= '2000' && x < '2101')) onChange(x || null); }} />;
}

function DayModal({ dia, itens, cat, disabled, onDate, onOpen, onNew, onClose }) {
  const [q, setQ] = useState('');
  const doDia = itens.filter(i => i.data === dia), outros = busca(itens.filter(i => i.data !== dia), q).sort((a, b) => !!a.data - !!b.data);
  return (
    <Modal title={fmt(dia, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} onClose={onClose} className="tall rm-day">
      {doDia.length > 0 && <ul className="rm-pick">{doDia.map(i => (
        <li key={i.id}><span className="rm-cat" style={{ '--c': cat(i.categoria_id)?.cor || '#bbb' }}>{i.titulo}</span>
          <button type="button" onClick={() => onOpen(i.id)}>Abrir</button>{onDate && <button type="button" disabled={disabled} onClick={() => onDate(i.id, null)}>Tirar a data</button>}</li>
      ))}</ul>}
      {onDate ? <><div className="rm-form"><label>Atribuir um roadmap a este dia<VoiceField autoFocus value={q} onChange={setQ} placeholder="Buscar pelo título ou resumo" /></label></div>
      <ul className="rm-pick scroll">{outros.map(i => (
        <li key={i.id}><button type="button" className="go" disabled={disabled} onClick={() => { onDate(i.id, dia); setQ(''); }}>
          <span className="rm-cat" style={{ '--c': cat(i.categoria_id)?.cor || '#bbb' }}>{i.titulo}</span>{i.data && <small>está em {dataBR(i.data)}</small>}</button></li>
      ))}{!outros.length && <li className="none">Nenhum roadmap encontrado.</li>}</ul></> : !doDia.length && <p className="ct-hint">Nenhum roadmap neste dia.</p>}
      <div className="modal-actions">{onDate && <button type="button" disabled={disabled} onClick={() => onNew(dia)}>＋ Novo roadmap neste dia</button>}<button type="button" className="primary" onClick={onClose}>Pronto</button></div>
    </Modal>
  );
}

// mes: 'AAAA-MM' (fica em RoadmapApp para não se perder ao abrir um roteiro) · onDate(id, 'AAAA-MM-DD' | null) · sem onDate (somente leitura): só dá para abrir
export default function Calendar({ itens, cat, disabled, mes, setMes, onDate, onOpen, onNew }) {
  const [hoje, setHoje] = useState(null);     // só no navegador: o fuso do servidor pode ser outro
  const [q, setQ] = useState(''), [dia, setDia] = useState(null), [over, setOver] = useState(null);
  const fixo = disabled || !onDate;   // as datas não mudam
  useEffect(() => { setHoje(hojeIso()); }, []);
  if (!hoje) return <div className="rm-cal" />;

  const atual = mes || hoje.slice(0, 7), [y, m] = atual.split('-').map(Number);
  const first = new Date(y, m - 1, 1), weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
  const dias = Array.from({ length: weeks * 7 }, (_, k) => iso(new Date(y, m - 1, 1 - first.getDay() + k)));
  const ir = n => setMes(iso(new Date(y, m - 1 + n, 1)).slice(0, 7));
  const semData = busca(itens.filter(i => !i.data), q), porDia = Map.groupBy(itens.filter(i => i.data), i => i.data);
  const noMes = itens.filter(i => i.data?.startsWith(atual)).length;

  const drop = data => ({   // dia ou lista "Sem data" (null) que recebe o que foi arrastado
    onDragOver: e => { if (fixo || !e.dataTransfer.types.includes('text/x-roadmap')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== (data || 'sem')) setOver(data || 'sem'); },
    onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); },
    onDrop: e => {
      const id = Number(e.dataTransfer.getData('text/x-roadmap')), i = itens.find(x => x.id === id); setOver(null);
      if (!i || fixo) return;
      e.preventDefault(); if ((i.data || null) !== data) onDate(id, data);
    },
  });
  const chip = i => (   // <div>, não <button>: o Firefox não arrasta botões
    <div key={i.id} role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} className="rm-chip" draggable={!fixo} title={i.titulo} style={{ '--c': cat(i.categoria_id)?.cor || '#bbb' }}
      onDragStart={e => { e.dataTransfer.setData('text/x-roadmap', String(i.id)); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setOver(null)}
      onClick={e => { e.stopPropagation(); if (!disabled) onOpen(i.id); }}
      onKeyDown={e => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(i.id); } if (!fixo && e.key === 'Delete' && i.data) onDate(i.id, null); }}>{i.titulo || 'Sem título'}</div>
  );
  const noDia = i => (   // no dia, o × tira a data (o roteiro volta para "Sem data")
    <div key={i.id} className="rm-chipw">{chip(i)}
      {!fixo && <button type="button" className="x" title="Tirar do calendário (não apaga o roteiro)" aria-label={`Tirar “${i.titulo || 'Sem título'}” do calendário`}
        onClick={e => { e.stopPropagation(); onDate(i.id, null); }}>×</button>}
    </div>
  );
  return (
    <div className="rm-cal">
      <section className="rm-month" aria-label="Calendário">
        <header>
          <button type="button" className="rm-btn" aria-label="Mês anterior" onClick={() => ir(-1)}>‹</button>
          <button type="button" className="rm-btn" aria-label="Próximo mês" onClick={() => ir(1)}>›</button>
          <h2 aria-live="polite">{fmt(`${atual}-01`, { month: 'long', year: 'numeric' })}</h2>
          <small>{noMes} {noMes === 1 ? 'roadmap' : 'roadmaps'} no mês</small>
          <button type="button" className="rm-btn" disabled={atual === hoje.slice(0, 7)} onClick={() => setMes(null)}>Hoje</button>
        </header>
        <div className="rm-days">
          {SEMANA.map(s => <b key={s}>{s}</b>)}
          {dias.map(d => {
            const l = porDia.get(d) || [];
            return (
              <div key={d} data-dia={d} className={`rm-dia${d.startsWith(atual) ? '' : ' fora'}${d === hoje ? ' hoje' : ''}${over === d ? ' over' : ''}`} {...drop(d)} onClick={() => setDia(d)}>
                <button type="button" className="n" aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}: ${l.length} roadmap(s). Abrir o dia`} aria-current={d === hoje ? 'date' : undefined}>{Number(d.slice(8))}</button>
                {l.slice(0, l.length > MAX ? MAX - 1 : MAX).map(noDia)}
                {l.length > MAX && <span className="mais">+{l.length - MAX + 1} roadmaps</span>}
              </div>
            );
          })}
        </div>
      </section>
      <aside className={`rm-sem${over === 'sem' ? ' over' : ''}`} aria-label="Roadmaps sem data" {...drop(null)}>
        <h3>Sem data <small>{itens.filter(i => !i.data).length}</small></h3>
        <p>Arraste para um dia, ou clique no dia.</p>
        <div className="rm-form"><VoiceField value={q} onChange={setQ} placeholder="Buscar" aria-label="Buscar roadmaps sem data" /></div>
        <div className="l">{semData.map(chip)}{!semData.length && <p>{q ? 'Nada encontrado.' : 'Todos têm data.'}</p>}</div>
      </aside>
      {dia && <DayModal dia={dia} itens={itens} cat={cat} disabled={fixo} onDate={onDate} onOpen={onOpen} onNew={d => { setDia(null); onNew(d); }} onClose={() => setDia(null)} />}
    </div>
  );
}
