'use client';
// Painel de funcionalidades (direita): lista com título, descrição, importância, urgência e feito/não feito.
// Usado em todas as ferramentas (a lista do Mindmap não tem urgência); quem usa controla se está aberto (a classe panel-open fica no elemento pai).
import { useEffect, useMemo, useState } from 'react';
import { copyText } from './clipboard';
import { MUDOU } from './FuncionalidadesModal';
import FuncionalidadeModal from './FuncionalidadeModal';

const NIVEIS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

// qual painel está aberto, lembrado no navegador: '' (nenhum), '1' (o da ferramenta) ou 'seg' (o de segurança, só do master). Abrir um fecha o outro
export function usePainel(chave, master) {
  const [aberto, setAberto] = useState('');
  useEffect(() => { try { const v = localStorage.getItem(chave); setAberto(v === '1' || (v === 'seg' && master) ? v : ''); } catch {} }, [chave, master]);
  return [aberto, qual => setAberto(o => { const n = o === qual ? '' : qual; try { localStorage.setItem(chave, n || '0'); } catch {} return n; })];
}

const SITUACOES = [['all', 'Todas'], ['0', 'A fazer'], ['1', 'Feitas']];

// O painel da ferramenta e, para o master, o de segurança: um só para o sistema inteiro, com a aba vermelha acima da outra. open e onToggle: de usePainel
export default function FeaturesPanel({ open, onToggle, master, ...p }) {
  return (
    <>
      {master && <Painel title="Funcionalidades de segurança" url="/api/funcionalidades/seguranca" levelKey="mm:seg:level" seg master editavel open={open === 'seg'} onToggle={() => onToggle('seg')} />}
      <Painel {...p} master={master} open={open === '1'} onToggle={() => onToggle('1')} />
    </>
  );
}

// url: lista (GET) e, com /id, marcar e editar (PATCH) · levelKey: onde o filtro fica guardado
// editavel: o master ganha o lápis, que abre o modal de edição (a lista do Mindmap vem do código e não é editada aqui)
function Painel({ title, url, levelKey, open, onToggle, master, editavel, seg }) {
  const [features, setFeatures] = useState(null), [erro, setErro] = useState(false);
  const [level, setLevel] = useState('all'), [urg, setUrg] = useState('all'), [sit, setSit] = useState('all'), [dep, setDep] = useState('all'), [copied, setCopied] = useState(null), [edit, setEdit] = useState(null);
  useEffect(() => { try { setLevel(localStorage.getItem(levelKey) || 'all'); setUrg(localStorage.getItem(`${levelKey}:u`) || 'all'); setSit(localStorage.getItem(`${levelKey}:s`) || 'all'); setDep(localStorage.getItem(`${levelKey}:d`) || 'all'); } catch {} }, [levelKey]);
  useEffect(() => {   // só busca quando o painel é aberto pela primeira vez
    if (!open || features) return;
    setErro(false);
    fetch(url).then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(setFeatures).catch(() => setErro(true));
  }, [open, features, url]);
  useEffect(() => { const f = () => setFeatures(null); window.addEventListener(MUDOU, f); return () => window.removeEventListener(MUDOU, f); }, []);   // importaram uma lista nova

  const mark = (id, checked) => setFeatures(list => list.map(x => (x.id === id ? { ...x, checked } : x)));
  const toggle = async f => {
    mark(f.id, !f.checked);
    try {
      const r = await fetch(`${url}/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ checked: !f.checked }) });
      if (!r.ok) throw new Error();
    } catch { mark(f.id, f.checked); }
  };
  // a editada volta para o lugar dela na ordem da lista: importância, urgência, id
  const trocar = n => setFeatures(l => l?.map(x => (x.id === n.id ? n : x)).sort((a, b) => b.importancia - a.importancia || (b.urgencia || 0) - (a.urgencia || 0) || a.id - b.id));
  const copy = async f => { await copyText(f.explicacao_ia || ''); setCopied(f.id); setTimeout(() => setCopied(c => (c === f.id ? null : c)), 1500); };
  const comUrg = !!features?.some(f => f.urgencia), filtrar = (set, chave) => e => { set(e.target.value); try { localStorage.setItem(chave, e.target.value); } catch {} };
  // departamentos: só a lista de segurança tem. O guardado no navegador pode não existir mais: aí vale "Todos"
  const deps = useMemo(() => [...new Set((features || []).map(f => f.departamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [features]), depto = deps.includes(dep) ? dep : 'all';
  const lista = (features || []).filter(f => (depto === 'all' || f.departamento === depto) && (level === 'all' || f.importancia === Number(level)) && (!comUrg || ((urg === 'all' || f.urgencia === Number(urg)) && (sit === 'all' || f.checked === (sit === '1')))));
  const niveis = ['all', ...NIVEIS].map(n => <option key={n} value={n}>{n === 'all' ? 'Todas' : n}</option>);

  return (
    <>
      <aside className={`rpanel ui${open ? ' on' : ''}${seg ? ' prot' : ''}`} aria-label={title} inert={!open}>
        <div className="rpanel-h">{title} <small>{features ? `${features.filter(f => f.checked).length}/${features.length} prontas` : '…'}</small></div>
        {comUrg ? <div className="rpanel-f tres">
          {deps.length > 0 && <label className="toda">Departamento<select value={depto} onChange={filtrar(setDep, `${levelKey}:d`)}><option value="all">Todos</option>{deps.map(d => <option key={d} value={d}>{d} ({features.filter(f => f.departamento === d).length})</option>)}</select></label>}
          <label>Importância<select value={level} onChange={filtrar(setLevel, levelKey)}>{niveis}</select></label>
          <label>Urgência<select value={urg} onChange={filtrar(setUrg, `${levelKey}:u`)}>{niveis}</select></label>
          <label>Situação<select value={sit} onChange={filtrar(setSit, `${levelKey}:s`)}>{SITUACOES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <span role="status">{lista.length === features.length ? `${lista.length} funcionalidades` : `${lista.length} de ${features.length} funcionalidades`}</span>
        </div> : <div className="rpanel-f">
          <label htmlFor="lvl">Nível de importância</label>
          <select id="lvl" value={level} onChange={filtrar(setLevel, levelKey)}>
            <option value="all">Todos os níveis</option>
            {NIVEIS.map(n => <option key={n} value={n}>Nível {n}{n === 10 ? ' (essencial)' : n === 1 ? ' (opcional)' : ''}</option>)}
          </select>
        </div>}
        <div className="rpanel-b">
          {lista.map(f => (
            <label key={f.id} className={`feat${f.checked ? ' done' : ''}`}>
              <input type="checkbox" checked={f.checked} disabled={!master} title={master ? undefined : 'Somente o master marca como desenvolvida'} onChange={() => toggle(f)} />
              <span className="feat-t"><span>{f.titulo}</span>
                <span className="feat-r">{comUrg ? <><em title={`Importância: ${f.importancia} de 10`}>Imp. {f.importancia}</em>{f.urgencia && <em className="urg" title={`Urgência: ${f.urgencia} de 10`}>Urg. {f.urgencia}</em>}</> : <em title="Nível de importância">{f.importancia}</em>}
                  {editavel && master && <button type="button" className="copy" title="Editar" aria-label={`Editar: ${f.titulo}`} onClick={e => { e.preventDefault(); e.stopPropagation(); setEdit(f); }}>
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z M13.5 6.5l4 4" /></svg></button>}
                  <button type="button" className={`copy${copied === f.id ? ' ok' : ''}`} title="Copiar explicação para IA" aria-label={`Copiar explicação para IA: ${f.titulo}`}
                    onClick={e => { e.preventDefault(); e.stopPropagation(); copy(f); }}>
                    {copied === f.id
                      ? <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                      : <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>}
                  </button></span></span>
              <span className="feat-d">{f.descricao}{depto === 'all' && f.departamento && <small>{f.departamento}</small>}</span>
            </label>
          ))}
          {!features && <p className="rpanel-empty">{erro ? 'Não foi possível carregar a lista. Feche e abra o painel para tentar de novo.' : 'Carregando…'}</p>}
          {features && !lista.length && <p className="rpanel-empty">{features.length ? 'Nenhuma funcionalidade com estes filtros.' : master ? 'Lista vazia. Importe o arquivo em Funções admin › Funcionalidades.' : 'Nenhuma funcionalidade cadastrada.'}</p>}
        </div>
      </aside>
      <button type="button" className={`rtab ui${seg ? ' prot' : ''}`} aria-expanded={open} aria-label={seg ? title : 'Painel de funcionalidades'} title={open ? 'Fechar painel' : seg ? `Abrir ${title.toLowerCase()}` : 'Abrir painel de funcionalidades'} onClick={onToggle}>{open ? '›' : '‹'}</button>
      {edit && <FuncionalidadeModal url={url} f={edit} departamentos={deps} onSaved={trocar} onClose={() => setEdit(null)} />}
    </>
  );
}
