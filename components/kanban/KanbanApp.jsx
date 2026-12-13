'use client';
// Kanban: sidebar com os quadros (meus e compartilhados comigo) e o quadro aberto, com filtros. Mesma moldura do Roadmap (ToolSide + roadmap.css).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLUNAS, PERIODO_DIAS } from '@/lib/kanban-core';
import DbViewer from '../DbViewer';
import FeaturesPanel, { usePainel } from '../FeaturesPanel';
import ShareModal from '../ShareModal';
import ToolSide from '../ToolSide';
import { call } from '../api';
import { DateField } from '../roadmap/Calendar';
import { Confirm } from '../roadmap/Modals';
import Board from './Board';
import { BoardModal, CardEditor, CardView } from './CardModals';
import '../roadmap/roadmap.css';
import './kanban.css';

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dia = (n, base = new Date()) => iso(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
const padrao = () => ({ de: dia(1 - PERIODO_DIAS), ate: dia(0) });
// dias do navegador → instantes; "até" hoje (ou vazio) vai sem limite final
const query = ({ de, ate }) => {
  const q = new URLSearchParams();
  if (de) q.set('desde', new Date(`${de}T00:00:00`).toISOString());
  if (ate && ate < dia(0)) q.set('ate', new Date(`${dia(1, new Date(`${ate}T00:00:00`))}T00:00:00`).toISOString());
  return q;
};
const guardado = { ler: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, gravar: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const VIS = { convidados: 'Compartilhado', publico: 'Público' };

export default function KanbanApp({ user, initial, initialId, initialSideOpen, initialCard, semAcesso }) {
  const [quadros, setQuadros] = useState(initial), [qid, setQid] = useState(initialId);
  const [board, setBoard] = useState(null);                // { quadro, pessoas, cards, total }: cards na ordem gravada
  const [loading, setLoading] = useState(false), [notice, setNotice] = useState(semAcesso ? 'O quadro não existe ou o dono não compartilhou com você. Se recebeu um convite por e-mail, abra o link do convite.' : '');
  const [periodo, setPeriodo] = useState(null);            // { de, ate } · null até o navegador dizer que dia é hoje
  const [texto, setTexto] = useState(''), [resp, setResp] = useState('');   // resp: '' (todos) | 'sem' | id
  const [ordem, setOrdem] = useState({}), [tagsAbertas, setTagsAbertas] = useState(false), [impedimentos, setImpedimentos] = useState(false);
  const [side, setSide] = useState(initialSideOpen), [dbOpen, setDbOpen] = useState(false);
  const [panel, togglePanel] = usePainel('mm:kb:panel', user.master);   // painel de funcionalidades
  const [dlg, setDlg] = useState(initialCard ? { k: 'ver', id: initialCard, ids: [initialCard] } : null);                    // { k: 'quadro' | 'del' | 'share' | 'ver' | 'editar', ... }
  useEffect(() => { setPeriodo(padrao()); setTagsAbertas(guardado.ler('mm:kb:tags') === '1'); setImpedimentos(guardado.ler('mm:kb:imp') === '1'); }, []);
  useEffect(() => { if (initialCard) window.history.replaceState(null, '', window.location.href.replace(/&card=[^&]*/, '')); }, [initialCard]);   // recarregar não reabre o card

  const atual = board?.quadro.id === qid ? board : null;
  const quadro = atual?.quadro || quadros.find(q => q.id === qid) || null;
  const dono = quadro?.papel === 'owner', pode = !!quadro && quadro.papel !== 'viewer';

  /* ----- carregar ----- */
  const pedido = useRef(0), fila = useRef(Promise.resolve());   // fila: movimentações, gravadas uma por vez
  const alvo = useRef(null); alvo.current = { qid, periodo };
  const load = useCallback(async () => {
    const n = ++pedido.current;
    setLoading(true);
    await fila.current;                                     // não lê o quadro no meio de uma movimentação
    const { qid: q, periodo: p } = alvo.current;
    try {
      const d = await call(`/api/kanban/quadros/${q}?${query(p)}`);
      if (n !== pedido.current) return;                     // já pediram outro quadro ou período
      setBoard(d); setQuadros(l => l.map(x => (x.id === d.quadro.id ? d.quadro : x)));
      setResp(r => (!r || r === 'sem' || d.pessoas.some(x => String(x.id) === r) ? r : ''));   // a pessoa do filtro saiu do quadro
    } catch (e) { if (n === pedido.current) setNotice(e.message === 'não encontrado' ? 'Este quadro não existe mais ou deixou de ser compartilhado com você.' : e.message); }
    if (n === pedido.current) setLoading(false);
  }, []);
  const invertido = !!periodo?.de && !!periodo.ate && periodo.de > periodo.ate;
  useEffect(() => { if (qid && periodo && !invertido) load(); }, [qid, periodo, invertido, load]);
  useEffect(() => { setResp(guardado.ler(`mm:kb:resp:${qid}`)); }, [qid]);

  /* ----- navegação: /kanban?q=<uuid> ----- */
  const abrir = useCallback((id, lista, push = true) => {
    const q = lista.find(x => x.id === id) || null;
    setQid(q?.id ?? null); setBoard(null); setTexto(''); setOrdem({}); setNotice(''); setDlg(null);
    if (push) window.history.pushState(null, '', q ? `/kanban?q=${q.uuid}` : '/kanban');
  }, []);
  useEffect(() => {
    const pop = () => { const u = new URLSearchParams(window.location.search).get('q'); abrir((quadros.find(q => q.uuid === u) || quadros[0])?.id, quadros, false); };
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, [abrir, quadros]);
  const toggleSide = () => { document.cookie = `mm_kb_side=${side ? 0 : 1}; Path=/; Max-Age=31536000; SameSite=Lax`; setSide(!side); };
  const logout = async () => { await fila.current; try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };

  /* ----- cards ----- */
  // a tela muda na hora; se não gravar, o quadro é lido de novo
  const mover = (id, status, antesDe) => {
    const c = atual?.cards.find(x => x.id === id); if (antesDe === id) return Promise.resolve();
    if (!c) {   // aberto por um link e fora do período da tela: grava e relê o quadro
      fila.current = fila.current.then(() => call(`/api/kanban/cards/${id}/mover`, 'POST', { status, antesDe })).then(() => {}, e => setNotice(`O card não foi movido: ${e.message}`)).then(() => { setTimeout(load); });
      return fila.current;
    }
    pedido.current++; setLoading(false);                    // uma leitura em andamento traria a posição antiga
    setBoard(b => { const l = b.cards.filter(x => x.id !== id), k = antesDe ? l.findIndex(x => x.id === antesDe) : -1; l.splice(k < 0 ? l.length : k, 0, { ...c, status }); return { ...b, cards: l }; });
    fila.current = fila.current.then(() => call(`/api/kanban/cards/${id}/mover`, 'POST', { status, antesDe })).then(() => {}, e => { setNotice(`O card não foi movido: ${e.message}`); setTimeout(load); });
    return fila.current;
  };
  const busca = texto.trim().toLowerCase();
  const colunas = useMemo(() => COLUNAS.map(col => {
    const todos = (atual?.cards || []).filter(c => c.status === col.key), o = ordem[col.key];
    const cards = todos.filter(c => (!resp || (resp === 'sem' ? !c.responsavel_id : String(c.responsavel_id) === resp)) && (!busca || `${c.titulo} ${c.previa} ${c.tags.join(' ')}`.toLowerCase().includes(busca)));
    if (o) cards.sort((a, b) => (o === 'asc' ? 1 : -1) * (a.created_at.localeCompare(b.created_at) || a.id - b.id));
    return { ...col, cards, total: todos.length };
  }), [atual, ordem, resp, busca]);
  // "Impedimentos" e "Concluído" dividem a última posição: só um aparece por vez
  const visiveis = colunas.filter(c => c.key !== (impedimentos ? 'concluido' : 'impedimentos'));
  const ver = id => setDlg({ k: 'ver', id, ids: (colunas.find(c => c.cards.some(x => x.id === id))?.cards || []).map(x => x.id) });

  const salvo = (c, { novo, ver: abre }) => {
    setDlg(abre ? { k: 'ver', id: c.id, ids: [c.id] } : null);
    // card novo com um período passado na tela: estende até hoje para ele aparecer
    if (novo && periodo.ate && periodo.ate < dia(0)) setPeriodo(p => ({ ...p, ate: dia(0) })); else load();
  };
  const quadroSalvo = q => {
    const l = quadros.some(x => x.id === q.id) ? quadros.map(x => (x.id === q.id ? q : x)) : [...quadros.filter(x => x.papel === 'owner'), q, ...quadros.filter(x => x.papel !== 'owner')];
    setQuadros(l);
    if (q.id === qid) load(); else abrir(q.id, l);
  };
  const excluirQuadro = async () => { await call(`/api/kanban/quadros/${quadro.id}`, 'DELETE'); const l = quadros.filter(x => x.id !== quadro.id); setQuadros(l); abrir(l[0]?.id, l); };

  const fecharShare = useCallback(() => { setDlg(null); load(); }, [load]);   // as pessoas do quadro podem ter mudado
  const trocaResp = v => { setResp(v); guardado.gravar(`mm:kb:resp:${qid}`, v); };
  const trocaTags = () => { setTagsAbertas(!tagsAbertas); guardado.gravar('mm:kb:tags', tagsAbertas ? '0' : '1'); };
  const trocaImp = () => { setImpedimentos(!impedimentos); guardado.gravar('mm:kb:imp', impedimentos ? '0' : '1'); };
  const trocaOrdem = k => setOrdem(o => ({ ...o, [k]: { '': 'desc', desc: 'asc', asc: '' }[o[k] || ''] }));
  const novo = status => setDlg({ k: 'editar', status, responsavel: Number(resp) || null });

  const item = q => (
    <section key={q.id} className={q.id === qid ? 'on' : ''}>
      <div className="rm-p">
        <button className="nm" title={q.descricao || q.nome} aria-current={q.id === qid ? 'page' : undefined} onClick={() => q.id !== qid && abrir(q.id, quadros)}>{q.nome}{(q.dono || VIS[q.visibilidade]) && <small>{q.dono ? `de ${q.dono}` : VIS[q.visibilidade]}</small>}</button>
        {q.id === qid && q.papel === 'owner' && <button className="icon" title="Configurar quadro" aria-label="Configurar quadro" onClick={() => setDlg({ k: 'quadro', quadro: q })}>⚙</button>}
      </div>
    </section>
  );
  const meus = quadros.filter(q => q.papel === 'owner'), comigo = quadros.filter(q => q.papel !== 'owner');
  const p0 = periodo && padrao(), mudouPeriodo = periodo && (periodo.de !== p0.de || periodo.ate !== p0.ate);
  const escondidos = atual ? atual.total - atual.cards.length : 0, nImp = colunas.find(c => c.key === 'impedimentos').cards.length;

  return (
    <div className={`rm-app kb-app${side ? ' side-open' : ''}${panel ? ' panel-open' : ''}`}>
      <ToolSide current="kanban" nome={['kan', 'ban']} rotulo="Kanban" user={user} open={side} onToggle={toggleSide} onDb={() => setDbOpen(true)} onLogout={logout}>
        <div className="side-h">Quadros <button className="icon" title="Novo quadro" aria-label="Novo quadro" onClick={() => setDlg({ k: 'quadro' })}>＋</button></div>
        <div className="rm-tree">
          {meus.map(item)}
          {!meus.length && <p className="rpanel-empty kb-nenhum">Nenhum quadro seu ainda.</p>}
          {comigo.length > 0 && <><div className="side-h kb-comigo">Compartilhados comigo</div>{comigo.map(item)}</>}
        </div>
      </ToolSide>

      <main className="rm-main">
        {notice && <p className="rm-notice" role="alert">{notice} <button aria-label="Fechar aviso" onClick={() => setNotice('')}>×</button></p>}
        {!quadro && <div className="rm-empty"><h1>Kanban</h1><p>Crie um quadro, distribua as demandas em cards e acompanhe cada uma até a conclusão. Você pode compartilhar o quadro com outras pessoas.</p><button className="rm-btn red" onClick={() => setDlg({ k: 'quadro' })}>＋ Criar quadro</button></div>}
        {quadro && (
          <div className="rm-page kb-page">
            <header className="rm-ph">
              <div><h1>{quadro.nome}</h1>{quadro.descricao && <p>{quadro.descricao}</p>}
                {!dono && <p className="kb-papel">Quadro de {quadro.dono} · {pode ? 'você pode editar' : 'somente leitura'}</p>}</div>
              <div className="rm-acts">
                {dono && <><button className="rm-btn" onClick={() => setDlg({ k: 'share' })}>Compartilhar</button>
                  <button className="rm-btn" onClick={() => setDlg({ k: 'quadro', quadro })}>⚙ Configurar</button>
                  <button className="rm-btn" onClick={() => setDlg({ k: 'del' })}>Excluir</button></>}
                {pode && <button className="rm-btn red" disabled={!atual} onClick={() => novo('backlog')}>＋ Novo card</button>}
              </div>
            </header>
            <div className="kb-filtros">
              <span className="kb-periodo" role="group" aria-label="Período" title="Mostra os cards criados, editados ou movidos no período">
                <label>De <DateField className="rm-date" value={periodo?.de} onChange={v => setPeriodo(p => ({ ...p, de: v || '' }))} /></label>
                <label>até <DateField className="rm-date" value={periodo?.ate} onChange={v => setPeriodo(p => ({ ...p, ate: v || '' }))} /></label>
                {mudouPeriodo && <button type="button" className="icon" title={`Voltar aos últimos ${PERIODO_DIAS} dias`} aria-label={`Voltar aos últimos ${PERIODO_DIAS} dias`} onClick={() => setPeriodo(padrao())}>↶</button>}
              </span>
              <input type="search" className="rm-date kb-busca" placeholder="Buscar card" aria-label="Buscar card" value={texto} onChange={e => setTexto(e.target.value)} />
              <select className="rm-date" aria-label="Responsável" value={resp} onChange={e => trocaResp(e.target.value)}>
                <option value="">Todos os responsáveis</option><option value="sem">Sem responsável</option>{atual?.pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
              <button className="rm-btn" title="Buscar as mudanças feitas por outras pessoas" disabled={loading || invertido || !periodo} onClick={load}>{loading ? 'Atualizando…' : '↻ Atualizar'}</button>
              <button className={`rm-btn kb-imp${impedimentos ? ' on' : ''}`} aria-pressed={impedimentos} title={impedimentos ? 'Voltar a mostrar Concluído' : 'Mostrar Impedimentos no lugar de Concluído'} onClick={trocaImp}>Impedimentos{nImp > 0 && ` (${nImp})`}</button>
              {invertido ? <span className="kb-fora bad" role="alert">A data inicial é maior que a final.</span>
                : escondidos > 0 && <span className="kb-fora">{escondidos} {escondidos === 1 ? 'card fora' : 'cards fora'} do período. <button type="button" onClick={() => setPeriodo({ de: '', ate: '' })}>Mostrar todos</button></span>}
            </div>
            {atual ? <Board key={qid} colunas={visiveis} pode={pode} tagsAbertas={tagsAbertas} onTags={trocaTags} ordem={ordem} onOrdem={trocaOrdem} onOpen={ver} onEdit={id => setDlg({ k: 'editar', id })} onNew={novo} onMove={mover} />
              : <p className="ct-hint">{loading || !periodo ? 'Carregando…' : 'Não foi possível abrir o quadro.'}</p>}
          </div>
        )}
      </main>
      <FeaturesPanel title="Funcionalidades do Kanban" url="/api/funcionalidades/kanban" levelKey="mm:kb:level" open={panel} onToggle={togglePanel} master={user.master} editavel />

      {dlg?.k === 'quadro' && <BoardModal quadro={dlg.quadro} call={call} onSaved={quadroSalvo} onClose={() => setDlg(null)} />}
      {dlg?.k === 'share' && <ShareModal api={`/api/kanban/quadros/${quadro.id}`} caminho="/kanban?q=" alvo="quadro" onClose={fecharShare} />}
      {dlg?.k === 'del' && <Confirm title="Excluir quadro?" text={`“${quadro.nome}” será excluído com ${atual ? `${atual.total} card(s)` : 'os cards'}, anexos e histórico, também para quem tem acesso a ele. Não dá para desfazer.`} onConfirm={excluirQuadro} onClose={() => setDlg(null)} />}
      {dlg?.k === 'ver' && <CardView id={dlg.id} ids={dlg.ids} pode={pode} call={call} onGo={id => setDlg(d => ({ ...d, id }))} onMove={mover} onEdit={id => setDlg({ k: 'editar', id })} onMudou={load} onClose={() => setDlg(null)} />}
      {dlg?.k === 'editar' && atual && <CardEditor id={dlg.id} quadroId={qid} status={dlg.status} responsavel={dlg.responsavel} pessoas={atual.pessoas} call={call} onSaved={salvo} onDeleted={() => { setDlg(null); load(); }} onClose={() => setDlg(null)} />}
      {dbOpen && <DbViewer onClose={() => setDbOpen(false)} />}
    </div>
  );
}
