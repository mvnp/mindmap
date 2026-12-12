'use client';
// Roadmap (gerador de roteiros): sidebar, lista do projeto, página do roteiro (bloco de notas + diretivas) e a ponte com a IA vermelha.
import { useCallback, useEffect, useRef, useState } from 'react';
import { clean, isEmptyHtml } from '@/lib/rich';
import AiAssistant from '../AiAssistant';
import AppMenu from '../AppMenu';
import DbViewer from '../DbViewer';
import FeaturesPanel from '../FeaturesPanel';
import Notifications from '../Notifications';
import AiField from './AiField';
import CoverPrompt from './CoverPrompt';
import Calendar, { DateField, dataBR } from './Calendar';
import { CategorySelect, Confirm, ItemModal, ProjectModal, itemAi } from './Modals';
import { AVALIAR, DirectivesModal, DirectivesPanel, Nota } from './Directives';
import ImportProject from './ImportProject';
import ItemList from './ItemList';
import Notepad from './Notepad';
import { exportPdf } from './pdf';
import { makeRoadmapTools, TEXT_FIELDS } from './tools';
import './roadmap.css';

// chamada à API: corpo em JSON ou FormData; devolve o JSON ou lança a mensagem de erro do servidor
async function call(url, method = 'GET', body, extra) {
  const json = body !== undefined && !(body instanceof FormData);
  let r;
  try { r = await fetch(url, { method, body: json ? JSON.stringify(body) : body, headers: json ? { 'Content-Type': 'application/json' } : undefined, ...extra }); }
  catch { throw new Error('Sem conexão com o servidor.'); }
  if (r.status === 401) { window.location.href = '/login?next=/roadmap'; throw new Error('sessão expirada'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `erro ${r.status}`);
  return d;
}
const itemUrl = id => `/api/roadmap/itens/${id}`;
const cleaned = f => (f.conteudo === undefined ? f : { ...f, conteudo: clean(f.conteudo) });
const GERAR = 'Escreva o roteiro completo a partir das especificações deste roadmap, preencha o resumo e avalie o resultado em todas as diretivas.';
const MELHORAR = 'Melhore este roteiro aplicando as sugestões das diretivas com as notas mais baixas, começando pelas de maior peso, e reavalie. Mantenha a minha voz e o que já funciona.';

export default function RoadmapApp({ user, initial, initialItem, initialProject, initialSideOpen, initialView, initialModo }) {
  const [data, setData] = useState(initial);               // { categorias, projetos, opcoes, temChaveUsuario }
  const [pid, setPid] = useState(initialItem?.projeto_id ?? (initial.projetos.some(p => p.id === initialProject) ? initialProject : initial.projetos[0]?.id ?? null));
  const [item, setItem] = useState(initialItem);
  const [rev, setRev] = useState(0);                       // muda quando o texto vem de fora do editor
  const [modo, setModo] = useState(initialModo);           // 'editar' | 'ver' (guardado em cookie, como a visualização do projeto)
  const [side, setSide] = useState(initialSideOpen);
  const [vista, setVista] = useState(initialView);         // roadmaps do projeto: 'cards' | 'lista' | 'mes'
  const [mes, setMes] = useState(null);                    // mês do calendário ('AAAA-MM'); null = o atual
  const [ask2, setAsk2] = useState(null);                  // exclusão pedida pela IA, esperando o usuário: { title, names, text, done(bool) }
  const [dlg, setDlg] = useState(null);                    // { k: 'projeto' | 'item' | 'diretivas' | 'del', ... }
  const [save, setSave] = useState('');                    // '' | 'pendente' | 'salvando' | 'salvo' | mensagem de erro
  const [notice, setNotice] = useState('');
  const [dbOpen, setDbOpen] = useState(false);
  const [panel, setPanel] = useState(false);               // painel de funcionalidades (direita), fechado por padrão
  useEffect(() => { try { setPanel(localStorage.getItem('mm:rm:panel') === '1'); } catch {} }, []);
  const [busy, setBusy] = useState(false);                 // IA trabalhando: o editor fica travado
  const [chat, setChat] = useState({ open: false, wide: false });
  const [pendente, setPendente] = useState(null);          // pedido a enviar quando o roadmap recém-criado estiver na tela
  const projeto = data.projetos.find(p => p.id === pid) || null;

  // referências para o que roda fora da renderização (salvamento automático e ferramentas da IA)
  const dataRef = useRef(data), itemRef = useRef(item), pidRef = useRef(pid), modoRef = useRef(modo);
  useEffect(() => { modoRef.current = modo; document.cookie = `mm_rm_modo=${modo}; Path=/; Max-Age=31536000; SameSite=Lax`; }, [modo]);
  const putData = useCallback(d => { dataRef.current = d; setData(d); }, []);
  const putItem = useCallback(i => { itemRef.current = i; setItem(i); }, []);
  const reload = useCallback(async () => { putData(await call('/api/roadmap')); }, [putData]);
  // reflete na sidebar e nos cartões o que mudou num roadmap
  const syncRow = useCallback(i => {
    const row = x => (x.id === i.id ? { ...x, titulo: i.titulo, resumo: i.resumo, formato: i.formato, categoria_id: i.categoria_id, nota: i.nota, data: i.data, updated_at: i.updated_at } : x);
    putData({ ...dataRef.current, projetos: dataRef.current.projetos.map(p => (p.id === i.projeto_id ? { ...p, itens: p.itens.map(row) } : p)) });
  }, [putData]);

  /* ----- salvamento automático: só os campos alterados, um envio por vez ----- */
  const dirty = useRef({}), timer = useRef(null), queue = useRef(Promise.resolve());
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const job = queue.current.then(async () => {
      const f = dirty.current, cur = itemRef.current;
      if (!cur || !Object.keys(f).length) return;
      dirty.current = {}; setSave('salvando');
      try {
        const r = await call(itemUrl(cur.id), 'PATCH', cleaned(f));
        syncRow(r);
        // a tela pode ter mudado durante o envio: os textos locais ficam, o resto (nota, avaliação…) vem do servidor
        const now = itemRef.current;
        if (now?.id === r.id) putItem({ ...r, ...Object.fromEntries(TEXT_FIELDS.map(k => [k, now[k]])), categoria_id: now.categoria_id, data: now.data });
        setSave(Object.keys(dirty.current).length ? 'pendente' : 'salvo');
      } catch (e) { dirty.current = { ...f, ...dirty.current }; setSave(e.message); throw e; }
    });
    queue.current = job.catch(() => {});
    return job;
  }, [syncRow, putItem]);
  const edit = p => {
    putItem({ ...itemRef.current, ...p }); Object.assign(dirty.current, p); setSave('pendente');
    clearTimeout(timer.current); timer.current = setTimeout(() => flush().catch(() => {}), 900);
  };
  useEffect(() => {
    const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); flush().catch(() => {}); } };
    const onLeave = e => {
      const cur = itemRef.current; if (!cur || !Object.keys(dirty.current).length) return;
      const body = cleaned(dirty.current);
      if (JSON.stringify(body).length < 20000) call(itemUrl(cur.id), 'PATCH', body, { keepalive: true }).catch(() => {});   // keepalive aceita no máximo 64 KB
      else { e.preventDefault(); flush().catch(() => {}); }   // texto longo: o navegador pergunta antes de sair
    };
    window.addEventListener('keydown', onKey); window.addEventListener('beforeunload', onLeave);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
  }, [flush]);

  /* ----- navegação (a URL acompanha: ?r=roadmap ou ?p=projeto) ----- */
  // roadmap que veio do servidor (ferramentas da IA): atualiza a lista e, se estiver aberto, a página e o editor
  const show = useCallback(i => {
    syncRow(i);
    if (itemRef.current?.id === i.id) { putItem({ ...i, ...dirty.current }); setRev(r => r + 1); }
  }, [syncRow, putItem]);
  const go = useCallback(async (p, id, push = true) => {
    try {
      await flush();   // se não salvar, não troca de página
      const i = id ? await call(itemUrl(id)) : null;
      pidRef.current = i ? i.projeto_id : p;
      putItem(i); setPid(pidRef.current); setRev(r => r + 1); setSave(''); setNotice('');
      if (push) window.history.pushState(null, '', i ? `/roadmap?r=${i.id}` : p ? `/roadmap?p=${p}` : '/roadmap');
    } catch (e) { setNotice(e.message); throw e; }
  }, [flush, putItem]);
  const nav = (p, id) => { if (!busy) go(p, id).catch(() => {}); };
  useEffect(() => {
    const pop = () => { const q = new URLSearchParams(window.location.search); go(Number(q.get('p')) || dataRef.current.projetos[0]?.id || null, q.get('r'), false).catch(() => {}); };
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, [go]);

  const toggleSide = () => { document.cookie = `mm_rm_side=${side ? 0 : 1}; Path=/; Max-Age=31536000; SameSite=Lax`; setSide(!side); };
  const pickView = v => { document.cookie = `mm_rm_view=${v}; Path=/; Max-Age=31536000; SameSite=Lax`; setVista(v); };
  // ordem manual: a tela muda na hora e cada mudança é gravada, uma por vez (a última vale)
  const orderQ = useRef(Promise.resolve());
  const reorder = (p, ids) => {
    putData({ ...dataRef.current, projetos: dataRef.current.projetos.map(x => (x.id === p ? { ...x, itens: ids.map(id => x.itens.find(i => i.id === id)).filter(Boolean) } : x)) });
    orderQ.current = orderQ.current.then(() => call(`/api/roadmap/projetos/${p}/ordem`, 'PUT', { ids })).then(() => setNotice(''))
      .catch(async e => { setNotice(`A ordem não foi salva: ${e.message}`); await reload().catch(() => {}); });
  };
  // data no calendário: mesma fila da ordem
  const setDate = (id, data) => {
    putData({ ...dataRef.current, projetos: dataRef.current.projetos.map(x => ({ ...x, itens: x.itens.map(i => (i.id === id ? { ...i, data } : i)) })) });
    orderQ.current = orderQ.current.then(() => call(itemUrl(id), 'PATCH', { data })).then(() => setNotice(''))
      .catch(async e => { setNotice(`A data não foi salva: ${e.message}`); await reload().catch(() => {}); });
  };
  const togglePanel = () => setPanel(o => { try { localStorage.setItem('mm:rm:panel', o ? '0' : '1'); } catch {} return !o; });
  const pdf = () => exportPdf(item, [projeto.nome, cat(item.categoria_id)?.nome, dataBR(item.data), item.formato, item.duracao], f => `${itemUrl(item.id)}/arquivos/${f.id}`)
    .catch(e => setNotice(`Não foi possível gerar o PDF: ${e.message}`));
  const logout = async () => {
    try { await flush(); } catch { return; }
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.href = '/login';
  };

  /* ----- IA ----- */
  const sendRef = useRef(null), api = useRef(null);
  useEffect(() => {
    const t = makeRoadmapTools({
      live: () => ({ projeto: dataRef.current.projetos.find(p => p.id === pidRef.current), projetos: dataRef.current.projetos, categorias: dataRef.current.categorias, item: itemRef.current, modo: modoRef.current }),
      call, flush, show, reload, setMode: setModo, open: id => go(null, id),
      confirm: (title, names, text) => new Promise(done => setAsk2({ title, names, text, done })),
      // a IA excluiu roadmaps: se o que está aberto foi junto, volta para o projeto
      removed: async ids => {
        if (ids.includes(itemRef.current?.id)) { clearTimeout(timer.current); dirty.current = {}; putItem(null); setSave(''); window.history.pushState(null, '', `/roadmap?p=${pidRef.current}`); }
        await reload();
      },
    });
    api.current = { readOnly: false, context: t.context, exec: t.exec, begin: t.begin, undoContent: t.undo, end: () => {}, reset: () => {} };
  }, [flush, show, reload, go, putItem]);
  const ask = async t => { if (busy) return; try { await flush(); } catch { return; } sendRef.current?.(t); };
  const onChat = useCallback((open, wide) => setChat({ open, wide }), []);
  useEffect(() => { if (pendente && item?.id === pendente.id) { setPendente(null); sendRef.current?.(pendente.t); } }, [pendente, item]);

  /* ----- ações dos modais ----- */
  const created = async (i, gerar) => { await reload(); await go(null, i.id); setModo('editar'); if (gerar) setPendente({ id: i.id, t: GERAR }); };
  const directivesSaved = async () => { await reload(); if (itemRef.current) { await flush(); show(await call(itemUrl(itemRef.current.id))); } };
  const remove = async d => {
    if (d.item) { clearTimeout(timer.current); dirty.current = {}; await queue.current; await call(itemUrl(d.item.id), 'DELETE'); putItem(null); }
    else await call(`/api/roadmap/projetos/${d.projeto.id}`, 'DELETE');
    await reload(); await go(d.item ? pid : dataRef.current.projetos[0]?.id ?? null);
  };

  const cat = id => data.categorias.find(c => c.id === id);
  const grupos = p => {   // roadmaps do projeto por categoria; "sem categoria" por último
    const g = new Map();
    for (const i of p.itens) {
      const c = cat(i.categoria_id), k = c?.id ?? 0;
      if (!g.has(k)) g.set(k, { id: k, nome: c?.nome || 'Sem categoria', cor: c?.cor || '#bbb', itens: [] });
      g.get(k).itens.push(i);
    }
    return [...g.values()].sort((a, b) => !a.id - !b.id || a.nome.localeCompare(b.nome));
  };
  const common = { call, categorias: data.categorias, onChanged: reload };
  const saveTxt = { pendente: 'Alterações não salvas…', salvando: 'Salvando…', salvo: 'Salvo ✓' }[save];
  const vazio = !item || isEmptyHtml(item.conteudo);

  const sidebar = (
    <aside className="rm-side" aria-label="Menu do Roadmap">
      <div className="logo">
        <button type="button" className="burger" title={side ? 'Fechar menu' : 'Abrir menu'} aria-label="Menu" aria-expanded={side} onClick={toggleSide}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3 4.5h12M3 9h12M3 13.5h12" /></svg>
        </button>
        {side && <span>road<b>map</b></span>}
      </div>
      {side && <AppMenu current="roadmap" />}
      <div className={side ? 'userbox' : 'rm-rail'}>
        {side && <><div className="u-name">{user.nome} {user.sobrenome}{user.master && <em>master</em>}</div><div className="u-mail" title={user.email}>{user.email}</div></>}
        <div className="u-actions">
          <Notifications onAccepted={d => { window.location.href = `/p/${d.uuid}`; }} />
          {user.master && <button onClick={() => setDbOpen(true)} title="Ver as tabelas e os dados do banco" aria-label="Banco de dados">
            {side ? 'Banco de dados' : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></svg>}
          </button>}
        </div>
      </div>
      {side && <>
        <div className="side-h">Projetos <button className="icon" style={{ marginLeft: 'auto' }} title="Importar projeto" aria-label="Importar projeto" disabled={busy} onClick={() => setDlg({ k: 'importar' })}>⬆</button><button className="icon" title="Novo projeto" aria-label="Novo projeto" onClick={() => setDlg({ k: 'projeto' })}>＋</button></div>
        <div className="rm-tree">
          {data.projetos.map(p => (
            <section key={p.id} className={p.id === pid ? 'on' : ''}>
              <div className="rm-p">
                <button className="nm" disabled={busy} title={p.descricao || p.nome} onClick={() => nav(p.id)}>{p.nome}{cat(p.categoria_id) && <small>{cat(p.categoria_id).nome}</small>}</button>
                {p.id === pid && <>
                  <button className="icon" title="Novo roadmap" aria-label="Novo roadmap" disabled={busy} onClick={() => setDlg({ k: 'item' })}>＋</button>
                  <button className="icon" title="Configurar projeto: token, modelo e prompt" aria-label="Configurar projeto" onClick={() => setDlg({ k: 'projeto', projeto: p })}>⚙</button>
                </>}
              </div>
              {p.id === pid && grupos(p).map(g => (
                <div key={g.id} className="rm-g"><h5 style={{ '--c': g.cor }}>{g.nome}</h5>
                  {g.itens.map(i => <button key={i.id} disabled={busy} className={i.id === item?.id ? 'on' : ''} onClick={() => nav(p.id, i.id)}><span>{i.titulo || 'Sem título'}</span><Nota n={i.nota} /></button>)}
                </div>
              ))}
            </section>
          ))}
          {!data.projetos.length && <p className="rpanel-empty">Nenhum projeto ainda.</p>}
        </div>
        <div className="side-foot"><button className="u-out" onClick={logout}>Sair</button></div>
      </>}
    </aside>
  );

  // Cards | Lista | Calendário: no projeto troca a visualização; dentro de um roteiro, salva e volta ao projeto já nela
  const vistas = (
    <span className="rm-seg" role="group" aria-label="Visualização do projeto">
      {[['cards', 'Cards'], ['lista', 'Lista'], ['mes', 'Calendário']].map(([v, nome]) => {
        const on = !item && vista === v;
        return <button key={v} className={on ? 'on' : ''} aria-pressed={item ? undefined : on} disabled={!!item && busy} onClick={() => { pickView(v); if (item) nav(pid); }}>{nome}</button>;
      })}
    </span>
  );

  const projectPage = projeto && !item && (
    <div className="rm-page">
      <header className="rm-ph">
        <div><h1>{projeto.nome}</h1>{projeto.descricao && <p>{projeto.descricao}</p>}</div>
        <div className="rm-acts">
          {projeto.itens.length > 0 && vistas}
          <button className="rm-btn" onClick={() => setDlg({ k: 'diretivas' })}>Diretivas</button>
          <button className="rm-btn" onClick={() => setDlg({ k: 'projeto', projeto })}>⚙ Configurar</button>
          <a className="rm-btn" href={`/api/roadmap/projetos/${projeto.id}/exportar`} download={`roadmap-${projeto.nome.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || projeto.id}.json`} title="Baixar o projeto inteiro, com os anexos, para importar em outro lugar">Exportar</a>
          <button className="rm-btn" disabled={busy} onClick={() => setDlg({ k: 'del', projeto })}>Excluir</button>
          <button className="rm-btn red" disabled={busy} onClick={() => setDlg({ k: 'item' })}>＋ Novo roadmap</button>
        </div>
      </header>
      {!projeto.itens.length && <div className="rm-empty small"><p>Nenhum roadmap neste projeto. Crie o primeiro em “Novo roadmap” ou peça direto à IA.</p></div>}
      {vista === 'lista' && projeto.itens.length > 0 && <ItemList key={pid} itens={projeto.itens} cat={cat} disabled={busy} onOpen={id => nav(pid, id)} onReorder={ids => reorder(pid, ids)} />}
      {vista === 'mes' && projeto.itens.length > 0 && <Calendar key={pid} itens={projeto.itens} cat={cat} disabled={busy} mes={mes} setMes={setMes} onDate={setDate} onOpen={id => nav(pid, id)} onNew={data => setDlg({ k: 'item', data })} />}
      {vista === 'cards' && grupos(projeto).map(g => (
        <section key={g.id} className="rm-sec"><h2 style={{ '--c': g.cor }}>{g.nome}</h2>
          <div className="rm-cards">
            {g.itens.map(i => (
              <button key={i.id} disabled={busy} onClick={() => nav(pid, i.id)}><span><strong>{i.titulo || 'Sem título'}</strong><Nota n={i.nota} /></span><p>{i.resumo || 'Sem resumo'}</p>{(i.formato || i.data) && <small>{[dataBR(i.data), i.formato].filter(Boolean).join(' · ')}</small>}</button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );

  const campoAi = projeto && item && itemAi(call, projeto, item, data.categorias);
  const itemPage = projeto && item && (
    <div className="rm-page">
      <header className="rm-head">
        <button className="rm-crumb" disabled={busy} title="Ver todos os roadmaps do projeto" onClick={() => nav(pid)}>‹ {projeto.nome}</button>
        <span className={`rm-save${saveTxt || !save ? '' : ' bad'}`} role="status">{saveTxt || (save && `Não salvou: ${save}`)}{!saveTxt && save && <button onClick={() => flush().catch(() => {})}>Tentar de novo</button>}</span>
        <div className="rm-tools">
          <CoverPrompt key={item.id} itemId={item.id} call={call} antes={flush} disabled={busy} onError={setNotice} onConfig={() => setDlg({ k: 'projeto', projeto })} />
          {vistas}
          <span className="rm-seg" role="group" aria-label="Interface">
            <button className={modo === 'editar' ? 'on' : ''} aria-pressed={modo === 'editar'} onClick={() => setModo('editar')}>Editar</button>
            <button className={modo === 'ver' ? 'on' : ''} aria-pressed={modo === 'ver'} onClick={() => setModo('ver')}>Visualizar</button>
          </span>
          {modo === 'ver' && <button className="rm-btn" title="Abre a impressão do navegador: escolha “Salvar como PDF”" onClick={pdf}>Exportar PDF</button>}
          <button className="rm-btn red" disabled={busy} onClick={() => ask(vazio ? GERAR : MELHORAR)}>✦ {vazio ? 'Gerar roteiro' : 'Melhorar'}</button>
          <button className="rm-btn" disabled={busy || vazio} onClick={() => ask(AVALIAR)}>✦ Avaliar</button>
          <button className="rm-btn" disabled={busy} title="Excluir este roadmap" aria-label="Excluir este roadmap" onClick={() => setDlg({ k: 'del', item })}>🗑</button>
        </div>
      </header>
      <div className="rm-title">
        {modo === 'ver'
          ? <><h1>{item.titulo || 'Sem título'}</h1>{cat(item.categoria_id) && <span className="rm-cat" style={{ '--c': cat(item.categoria_id).cor }}>{cat(item.categoria_id).nome}</span>}{item.data && <span className="rm-cat dt">{dataBR(item.data)}</span>}</>
          : <><AiField ai={campoAi} campo="item.titulo" key={item.id} className="big" maxLength={200} value={item.titulo} disabled={busy} aria-label="Título" placeholder="Título do roteiro" onChange={v => edit({ titulo: v })} />
              <CategorySelect {...common} ia={campoAi} value={item.categoria_id} disabled={busy} onChange={v => edit({ categoria_id: v })} />
              <DateField className="rm-date" value={item.data} disabled={busy} aria-label="Data no calendário" title="Data no calendário" onChange={v => edit({ data: v })} /></>}
      </div>
      <div className="rm-grid">
        <Notepad key={item.id} ai={campoAi} item={item} rev={rev} modo={modo} locked={busy} edit={edit} call={call}
          onItem={i => { if (itemRef.current?.id === i.id) putItem({ ...itemRef.current, arquivos: i.arquivos, links: i.links }); }} />
        <DirectivesPanel item={item} diretivas={projeto.diretivas} busy={busy} vazio={vazio} ask={ask} onEdit={() => setDlg({ k: 'diretivas' })} />
      </div>
    </div>
  );

  return (
    <div className={`rm-app${side ? ' side-open' : ''}${chat.open ? (chat.wide ? ' chat-wide' : ' chat-open') : ''}${panel ? ' panel-open' : ''}`}>
      {sidebar}
      <main className="rm-main">
        {notice && <p className="rm-notice" role="alert">{notice} <button aria-label="Fechar aviso" onClick={() => setNotice('')}>×</button></p>}
        {!projeto && <div className="rm-empty"><h1>Gerador de roteiros</h1><p>Crie um projeto, descreva o roteiro e a IA escreve, avalia e melhora com você.</p><button className="rm-btn red" onClick={() => setDlg({ k: 'projeto' })}>＋ Criar projeto</button><button className="rm-btn" onClick={() => setDlg({ k: 'importar' })}>⬆ Importar projeto</button></div>}
        {projectPage}
        {itemPage}
      </main>
      <FeaturesPanel title="Funcionalidades do Roadmap" url="/api/roadmap/funcionalidades" levelKey="mm:rm:level" open={panel} onToggle={togglePanel} master={user.master} />

      {projeto && <AiAssistant key={projeto.id} api={api} scope="roadmap" storageKey={`mm:ai:rm:${projeto.id}`} panelOpen={panel} onExpandedChange={onChat}
        roadmap={{ projeto: projeto.id, vendo: item ? { tipo: 'Vendo o roteiro:', nome: item.titulo || 'Sem título' } : { tipo: 'Vendo o projeto:', nome: projeto.nome }, temChave: projeto.temChave, onSetup: () => setDlg({ k: 'projeto', projeto }), onBusy: setBusy, sendRef }} />}

      {dlg?.k === 'projeto' && <ProjectModal {...common} projeto={dlg.projeto} opcoes={data.opcoes} temChaveUsuario={data.temChaveUsuario} onSaved={(p, novo) => { if (novo) nav(p.id); }} onClose={() => setDlg(null)} />}
      {dlg?.k === 'importar' && <ImportProject call={call} onDone={async id => { await reload(); await nav(id); }} onClose={() => setDlg(null)} />}
      {dlg?.k === 'item' && projeto && <ItemModal {...common} projeto={projeto} data={dlg.data} onCreated={created} onClose={() => setDlg(null)} />}
      {dlg?.k === 'diretivas' && projeto && <DirectivesModal call={call} projeto={projeto} onChanged={directivesSaved} onClose={() => setDlg(null)} />}
      {dlg?.k === 'del' && <Confirm title={dlg.item ? 'Excluir roadmap?' : 'Excluir projeto?'} onConfirm={() => remove(dlg)} onClose={() => setDlg(null)}
        text={dlg.item ? `“${dlg.item.titulo}” será excluído com os arquivos, links e notas. Não dá para desfazer.` : `“${dlg.projeto.nome}” será excluído com ${dlg.projeto.itens.length} roadmap(s), arquivos e notas. Não dá para desfazer.`} />}
      {ask2 && <Confirm title={ask2.title} onConfirm={() => ask2.done(true)} onClose={() => { ask2.done(false); setAsk2(null); }}
        text={<>A IA pediu para excluir:<span className="rm-del">{ask2.names.map((n, i) => <span key={i}>{n || 'Sem título'}</span>)}</span>{ask2.text}</>} />}
      {dbOpen && <DbViewer onClose={() => setDbOpen(false)} />}
    </div>
  );
}
