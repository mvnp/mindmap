'use client';
// Landing Pages: lista na sidebar, a página renderizada no centro, chat da IA e notepad flutuante.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BRIEFING, GERAR, SITUACOES, briefingCheio, faltaNoBriefing, textosDe, trocarTexto } from '@/lib/landing-core';
import AiAssistant from '../AiAssistant';
import DbViewer from '../DbViewer';
import FeaturesPanel, { usePainel } from '../FeaturesPanel';
import ToolSide from '../ToolSide';
import { call } from '../api';
import { Nota } from '../roadmap/Directives';
import { Confirm } from '../roadmap/Modals';
import { ContatosModal, ProdutosModal, SecoesModal, VersoesModal } from './Listas';
import { API, BriefingModal, ConfigModal, PaginaModal, PublicarModal } from './Modais';
import Notepad from './Notepad';
import Refinar, { semQuebras } from './Refinar';
import { makeLandingTools } from './tools';
import '../roadmap/roadmap.css';
import './landing.css';

const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ESCREVER = nomes => `Escreva o conteúdo das seções que ainda estão vazias: ${nomes.join(', ')}. Siga o estilo que a página já tem, sem mudar as outras seções, e reavalie a página.`;
// nada escrito ainda. A VSL já nasce com o player: sozinha ela é uma página; junto de seções em branco, não conta
const vazia = p => { const l = p.secoes.filter(s => s.ativo); return !l.some(s => s.html && s.tipo !== 'vsl') && (!l.length || l.some(s => !s.html)); };
const APLICAR = 'Preenchi o briefing da página. Ajuste a página a ele: corrija o que estiver em desacordo, use os dados novos no lugar dos marcadores e mantenha as seções e o visual que não conflitarem. Depois reavalie.';
const conteudoDe = p => p && JSON.stringify([p.titulo, p.css, p.video, p.vsl, p.secoes]);   // o que aparece na prévia
const Icone = ({ d, t = 18 }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

const emTexto = h => { const t = document.createElement('textarea'); t.innerHTML = h; return t.value; }, emHtml = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');

export default function LandingApp({ user, initial, inicial }) {
  const [data, setData] = useState(initial);               // { paginas, config }
  const [pagina, setPagina] = useState(inicial);
  const [side, setSide] = useState(!inicial);              // recolhe quando uma página é aberta
  const [busca, setBusca] = useState(''), [tela, setTela] = useState('pc');
  const [rev, setRev] = useState({ n: 0, s: '' });         // recarrega a prévia; s = seção para onde ela rola
  const [dlg, setDlg] = useState(null), [dbOpen, setDbOpen] = useState(false), [np, setNp] = useState(false);
  const [panel, togglePanel] = usePainel('mm:lp:panel', user.master);   // painel de funcionalidades
  const [refinar, setRefinar] = useState(false), palco = useRef(null), guardada = useRef(false);   // guardada: já há uma versão de antes deste Refinar
  const [foco, setFoco] = useState(null);                  // id da seção que a IA deve editar
  const [busy, setBusy] = useState(false), [chat, setChat] = useState({ open: false, wide: false }), [notice, setNotice] = useState(''), [copiado, setCopiado] = useState(false);
  const [ask2, setAsk2] = useState(null);                  // exclusão pedida pela IA, esperando o usuário
  const [pendente, setPendente] = useState(null);          // gerar assim que a página recém-criada estiver na tela
  const paginaRef = useRef(pagina), focoRef = useRef(foco); focoRef.current = foco;

  /* ----- anotações: salvamento automático, um envio por vez ----- */
  const [texto, setTexto] = useState(inicial?.anotacoes || ''), [estado, setEstado] = useState(''), sujo = useRef(null), timer = useRef(null), fila = useRef(Promise.resolve());
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const job = fila.current.then(async () => {
      if (sujo.current === null) return;
      const t = sujo.current, id = paginaRef.current.id; sujo.current = null; setEstado('Salvando…');
      try { const p = await call(`${API}/${id}`, 'PATCH', { anotacoes: t }); if (paginaRef.current?.id === id) { paginaRef.current = p; setPagina(p); } setEstado('Salvo ✓'); }
      catch (e) { sujo.current ??= t; setEstado(`Não salvou: ${e.message}`); throw e; }
    });
    fila.current = job.catch(() => {}); return job;
  }, []);
  const mudarTexto = t => { setTexto(t); sujo.current = t; setEstado('Alterações não salvas…'); clearTimeout(timer.current); timer.current = setTimeout(() => flush().catch(() => {}), 900); };
  useEffect(() => { const sair = e => { if (sujo.current !== null) { e.preventDefault(); flush().catch(() => {}); } }; window.addEventListener('beforeunload', sair); return () => window.removeEventListener('beforeunload', sair); }, [flush]);

  /* ----- página aberta e lista ----- */
  // p: a página como veio do servidor. Só recarrega a prévia se o que aparece nela mudou
  const show = useCallback((p, ancora) => {
    if (paginaRef.current?.id !== p.id) return;
    if (conteudoDe(paginaRef.current) !== conteudoDe(p)) setRev(r => ({ n: r.n + 1, s: ancora || '' }));
    paginaRef.current = p; setPagina(p); if (sujo.current === null) setTexto(p.anotacoes);
    setFoco(f => (p.secoes.some(s => s.id === f) ? f : null));
    setData(d => ({ ...d, paginas: d.paginas.map(x => (x.id === p.id ? { ...x, ...Object.fromEntries(Object.keys(x).map(k => [k, p[k]])) } : x)) }));
  }, []);
  const reler = useCallback(async () => { setData(await call('/api/landing')); const id = paginaRef.current?.id; if (id) show(await call(`${API}/${id}`)); }, [show]);
  const abrir = useCallback(async (id, push = true) => {
    try {
      await flush();
      const p = id ? await call(`${API}/${id}`) : null;
      paginaRef.current = p; setPagina(p); setTexto(p?.anotacoes || ''); setEstado(''); setFoco(null); setRefinar(false); setNotice(''); setRev({ n: 0, s: '' }); setSide(!p); if (!p) setNp(false);
      if (push) window.history.pushState(null, '', p ? `/landing-pages?l=${p.id}` : '/landing-pages');
    } catch (e) { setNotice(e.message); throw e; }
  }, [flush]);
  const nav = id => { if (!busy) abrir(id).catch(() => {}); };
  useEffect(() => { const pop = () => abrir(new URLSearchParams(window.location.search).get('l'), false).catch(() => {}); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop); }, [abrir]);
  const logout = async () => { try { await flush(); } catch { return; } try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };

  /* ----- IA ----- */
  const sendRef = useRef(null), api = useRef(null);
  useEffect(() => {
    const t = makeLandingTools({ live: () => ({ pagina: paginaRef.current, foco: focoRef.current }), call, flush, show, confirm: (title, names, text) => new Promise(done => setAsk2({ title, names, text, done })) });
    api.current = { readOnly: false, context: t.context, exec: t.exec, begin: t.begin, undoContent: t.undo, end: () => {}, reset: () => {} };
  }, [flush, show]);
  const ask = async t => { if (busy) return; try { await flush(); } catch { return; } sendRef.current?.(t); };
  const onChat = useCallback((open, wide) => setChat({ open, wide }), []);
  useEffect(() => { if (pendente && pagina?.id === pendente && sendRef.current) { setPendente(null); sendRef.current(GERAR); } }, [pendente, pagina]);

  const salva = async (p, gerar) => {
    if (p.id === paginaRef.current?.id) {
      show(p); if (!gerar) return;
      const vazias = p.secoes.filter(s => s.ativo && !s.html); if (vazias.length) ask(vazia(p) ? GERAR : ESCREVER(vazias.map(s => s.nome)));
      return;
    }
    setData(await call('/api/landing')); await abrir(p.id); if (gerar) setPendente(p.id);
  };
  const excluir = async p => { if (p.id === paginaRef.current?.id) { clearTimeout(timer.current); sujo.current = null; } await call(`${API}/${p.id}`, 'DELETE'); if (p.id === paginaRef.current?.id) await abrir(null); setData(await call('/api/landing')); };
  // x: { secao, n, cru, texto } do lápis clicado. Parte da versão do servidor e só troca se o texto ainda for o que está na tela
  const salvarTexto = async (x, novo) => {
    const url = `${API}/${paginaRef.current.id}`, p = await call(url), s = p.secoes.find(y => y.id === x.secao), t = s && textosDe(s.html)[x.n], lido = t && emTexto(t.texto);
    if (!t || (x.cru ? lido.trim() : semQuebras(lido)) !== x.texto) { show(p); throw new Error('A página mudou enquanto você editava. Feche e clique no lápis de novo.'); }
    if (!guardada.current) { await call(`${url}/versoes`, 'POST', { rotulo: 'Antes de refinar os textos' }); guardada.current = true; }
    show(await call(`${url}/secoes/${s.id}`, 'PATCH', { html: trocarTexto(s.html, x.n, x.cru ? emHtml(novo) : emHtml(novo).replace(/\s*\n\s*/g, '<br>')) }));
  };
  const copiar = async () => { try { await navigator.clipboard.writeText(pagina.dominio ? `https://${pagina.dominio}` : `${window.location.origin}/landingpage/${pagina.slug}`); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { setNotice('Não foi possível copiar o link.'); } };

  const q = semAcento(busca.trim().replace(/^#/, '')), vistas = data.paginas.filter(p => !q || semAcento(`${p.titulo} ${p.hashtags} ${p.slug}`).includes(q));
  const vazio = pagina && vazia(pagina), emFoco = pagina?.secoes.find(s => s.id === foco);

  const linha = p => (
    <button key={p.id} disabled={busy} className={p.id === pagina?.id ? 'on' : ''} aria-current={p.id === pagina?.id || undefined} onClick={() => nav(p.id)}>
      <span><strong>{p.titulo}</strong><small><i className={`lp-tag ${p.situacao}`}>{SITUACOES[p.situacao]}</i>{p.novos > 0 && <b className="lp-novos">{p.novos} {p.novos === 1 ? 'contato novo' : 'contatos novos'}</b>}</small></span><Nota n={p.nota} />
    </button>
  );
  return (
    <div className={`rm-app lp-app${side ? ' side-open' : ''}${chat.open ? (chat.wide ? ' chat-wide' : ' chat-open') : ''}${panel ? ' panel-open' : ''}`}>
      <ToolSide current="landing" nome={['landing ', 'pages']} rotulo="Landing Pages" user={user} open={side} onToggle={() => setSide(s => !s)} onDb={() => setDbOpen(true)} onLogout={logout}>
        <div className="side-h">Páginas <button className="icon" style={{ marginLeft: 'auto' }} title="Configurar IA: chave, modelo e prompts" aria-label="Configurar IA" onClick={() => setDlg('config')}>⚙</button><button className="icon" title="Nova landing page" aria-label="Nova landing page" disabled={busy} onClick={() => setDlg('nova')}>＋</button></div>
        {data.paginas.length > 0 && <input className="lp-busca" type="search" value={busca} placeholder="Buscar título ou #hashtag" aria-label="Buscar página" onChange={e => setBusca(e.target.value)} />}
        <div className="rm-tree lp-lista">{vistas.map(linha)}{!vistas.length && <p className="rpanel-empty">{data.paginas.length ? 'Nenhuma página encontrada.' : 'Nenhuma página ainda.'}</p>}</div>
      </ToolSide>

      <main className="rm-main">
        {notice && <p className="rm-notice" role="alert">{notice} <button aria-label="Fechar aviso" onClick={() => setNotice('')}>×</button></p>}
        {!pagina && (data.paginas.length
          ? <div className="rm-page"><header className="rm-ph"><div><h1>Landing pages</h1><p>Escolha uma página para abrir.</p></div><div className="rm-acts"><button className="rm-btn" onClick={() => setDlg('config')}>⚙ Configurar IA</button><button className="rm-btn red" onClick={() => setDlg('nova')}>＋ Nova página</button></div></header>
              <div className="rm-cards">{data.paginas.map(p => <button key={p.id} onClick={() => nav(p.id)}><span><strong>{p.titulo}</strong><Nota n={p.nota} /></span><p>{p.descricao || 'Sem descrição'}</p><small><i className={`lp-tag ${p.situacao}`}>{SITUACOES[p.situacao]}</i> {p.contatos} {p.contatos === 1 ? 'contato' : 'contatos'}{p.hashtags && ` · ${p.hashtags.split(', ').map(h => `#${h}`).join(' ')}`}</small></button>)}</div></div>
          : <div className="rm-empty"><h1>Landing pages com IA</h1><p>Cadastre a oferta, escolha as seções e a IA constrói a página com você, pelo chat.</p><button className="rm-btn red" onClick={() => setDlg('nova')}>＋ Criar a primeira página</button><button className="rm-btn" onClick={() => setDlg('config')}>⚙ Configurar IA</button></div>)}
        {pagina && <>
          <header className="lp-top">
            <h1 title={pagina.titulo}>{pagina.titulo}</h1>
            <button className={`lp-tag ${pagina.situacao}`} disabled={busy} title="Mudar quem pode ver a página" onClick={() => setDlg('publicar')}>{SITUACOES[pagina.situacao]}</button>
            <div className="rm-tools">
              <span className="rm-seg" role="group" aria-label="Tamanho da tela">{[['pc', 'Computador'], ['cel', 'Celular']].map(([id, nome]) => <button key={id} className={tela === id ? 'on' : ''} aria-pressed={tela === id} onClick={() => setTela(id)}>{nome}</button>)}</span>
              <a className="rm-btn lp-ic" href={`/landing-pages/${pagina.id}/previa`} target="_blank" rel="noopener" title="Abrir a pré-visualização em nova aba" aria-label="Abrir a pré-visualização em nova aba"><Icone d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" /></a>
              <button className="rm-btn" disabled={busy} onClick={() => setDlg('secoes')}>Seções</button>
              <button className="rm-btn" disabled={busy} title="Pôr um produto do catálogo na página" onClick={() => setDlg('produtos')}>Produtos</button>
              <button className="rm-btn" disabled={busy} onClick={() => setDlg('versoes')}>Versões</button>
              <button className="rm-btn" onClick={() => setDlg('contatos')}>Contatos{pagina.novos > 0 && <b className="lp-novos">{pagina.novos}</b>}</button>
              <button className="rm-btn" disabled={busy} onClick={() => setDlg('editar')}>Editar</button>
              <button className="rm-btn" disabled={busy} title={`Briefing: ${briefingCheio(pagina.briefing)} de ${BRIEFING.length} campos preenchidos`} onClick={() => setDlg('briefing')}>Briefing</button>
              <button className={`rm-btn lp-ref${refinar ? ' on' : ''}`} aria-pressed={refinar} disabled={busy || vazio} title={refinar ? 'Tirar os lápis da página' : 'Mostrar um lápis em cada texto da página'} onClick={() => { guardada.current = false; setRefinar(v => !v); }}>Refinar</button>
              {pagina.situacao === 'rascunho' ? <button className="rm-btn red" disabled={busy || vazio} title={vazio ? 'Gere o conteúdo antes de publicar' : undefined} onClick={() => setDlg('publicar')}>Publicar</button> : <button className="rm-btn red" onClick={copiar}>{copiado ? 'Copiado ✓' : 'Copiar link'}</button>}
              <button className="rm-btn lp-ic" disabled={busy} title="Excluir esta página" aria-label="Excluir esta página" onClick={() => setDlg('excluir')}><Icone d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></button>
            </div>
          </header>
          <div ref={palco} className={`lp-palco ${tela}`}>
            {vazio && !busy
              ? <div className="rm-empty"><h1>A página ainda está vazia</h1><p>{pagina.secoes.some(s => s.ativo) ? `A IA vai escrever: ${pagina.secoes.filter(s => s.ativo).map(s => s.nome).join(', ')}.` : 'Escolha em “Editar” quais seções ela terá.'}</p><button className="rm-btn red" disabled={!pagina.secoes.some(s => s.ativo)} onClick={() => ask(GERAR)}>✦ Gerar página</button><button className="rm-btn" onClick={() => setDlg('briefing')}>{briefingCheio(pagina.briefing) ? 'Ver briefing' : 'Preencher briefing antes'}</button>{faltaNoBriefing(pagina.briefing).length > 0 && <p className="lp-falta" role="note">Para a IA acertar de primeira, preencha no briefing: <b>{faltaNoBriefing(pagina.briefing).join(', ')}</b>. Dá para gerar assim mesmo.</p>}</div>
              : <iframe key={`${pagina.id}:${tela}`} title={`Pré-visualização de ${pagina.titulo}`} src={`/landing-pages/${pagina.id}/previa?e&v=${rev.n}${rev.s ? `&s=${encodeURIComponent(rev.s)}` : ''}`} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />}
          </div>
          {refinar && !busy && !vazio && <Refinar key={`${pagina.id}:${tela}`} palco={palco} pagina={pagina} salvar={salvarTexto} />}
        </>}
      </main>

      <FeaturesPanel title="Funcionalidades das Landing Pages" url="/api/funcionalidades/landing" levelKey="mm:lp:level" open={panel} onToggle={togglePanel} master={user.master} editavel />
      {/* irmãos com a mesma key deixam o antigo preso na tela: cada um tem o seu prefixo */}
      {pagina && <button type="button" className={`lp-np-b${np ? ' on' : ''}`} aria-pressed={np} title="Notepad: anotações, requisitos e HTML" aria-label="Notepad" onClick={() => setNp(v => !v)}><Icone t={21} d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5" />{pagina.desatualizada && <i title="A página mudou depois da avaliação" />}</button>}
      {pagina && np && <Notepad key={`np${pagina.id}`} pagina={pagina} anot={{ texto, estado, mudar: mudarTexto }} busy={busy} ask={ask} onPagina={show} onClose={() => setNp(false)} />}
      {pagina && <AiAssistant key={`ia${pagina.id}`} api={api} scope="landing" storageKey={`mm:ai:lp:${pagina.id}`} panelOpen={panel} onExpandedChange={onChat}
        roadmap={{ projeto: pagina.id, temChave: data.config.temChave, onSetup: () => setDlg('config'), onBusy: setBusy, sendRef, vendo: emFoco ? { tipo: 'Editando a seção:', nome: emFoco.nome, limpar: () => setFoco(null) } : { tipo: 'Editando a página:', nome: pagina.titulo } }} />}

      {(dlg === 'nova' || (dlg === 'editar' && pagina)) && <PaginaModal pagina={dlg === 'editar' ? pagina : null} config={data.config} maxPrompt={data.config.maxPrompt} onSaved={salva} onPagina={show} onClose={() => setDlg(null)} />}
      {dlg === 'briefing' && pagina && <BriefingModal valor={pagina.briefing} contexto={pagina} aplicar={vazio ? 'Salvar e gerar página' : 'Salvar e aplicar na página'} onSalvar={async (briefing, ia) => { show(await call(`${API}/${pagina.id}`, 'PATCH', { briefing })); if (ia) ask(vazio ? GERAR : APLICAR); }} onClose={() => setDlg(null)} />}
      {dlg === 'publicar' && pagina && <PublicarModal pagina={pagina} onSaved={show} onClose={() => setDlg(null)} />}
      {dlg === 'config' && <ConfigModal config={data.config} onSaved={config => setData(d => ({ ...d, config }))} onClose={() => setDlg(null)} />}
      {dlg === 'secoes' && pagina && <SecoesModal pagina={pagina} travado={busy} onPagina={show} onEditar={s => { setFoco(s.id); sendRef.current?.(); }} onClose={() => setDlg(null)} />}
      {dlg === 'produtos' && pagina && <ProdutosModal pagina={pagina} onPagina={show} onClose={() => setDlg(null)} />}
      {dlg === 'versoes' && pagina && <VersoesModal pagina={pagina} onPagina={show} onClose={() => setDlg(null)} />}
      {dlg === 'contatos' && pagina && <ContatosModal pagina={pagina} onMudou={reler} onClose={() => setDlg(null)} />}
      {dlg === 'excluir' && pagina && <Confirm title="Excluir landing page?" onConfirm={() => excluir(pagina)} onClose={() => setDlg(null)} text={`“${pagina.titulo}” sai do ar e é excluída com os anexos, as versões e ${pagina.contatos ? `${pagina.contatos} ${pagina.contatos === 1 ? 'contato recebido' : 'contatos recebidos'}` : 'os contatos'}. Não dá para desfazer.`} />}
      {ask2 && <Confirm title={ask2.title} onConfirm={() => ask2.done(true)} onClose={() => { ask2.done(false); setAsk2(null); }} text={<>A IA pediu para excluir:<span className="rm-del">{ask2.names.map((n, i) => <span key={i}>{n}</span>)}</span>{ask2.text}</>} />}
      {dbOpen && <DbViewer onClose={() => setDbOpen(false)} />}
    </div>
  );
}
