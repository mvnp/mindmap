'use client';
// Moldura da Academy: barra do topo, tema claro/escuro, qual Academy está aberta, modo Visualizar | Editar (o professor, nas Academies dele, e o master) e a rolagem da página.
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ehAluno, permitidas } from '@/lib/ferramentas';
import { areaDaRota, partesDe } from '@/lib/membros-core';
import EscolherArea from '../EscolherArea';
import SmtpModal from '../SmtpModal';
import FeaturesPanel, { usePainel } from '../FeaturesPanel';
import { call } from '../api';
import Assistente from './Assistente';
import Icone from './Icone';
import Andamento from './Andamento';
import { aoVoltar, iniciar, limparAnexos } from './nativo';
import '../roadmap/roadmap.css';
import './membros.css';

const Ctx = createContext(null);
export const useMembros = () => useContext(Ctx);
export const sair = async () => { await limparAnexos(); try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };
const cookie = (k, v) => { document.cookie = `${k}=${v}; path=/membros; max-age=31536000; samesite=lax`; };
export const quando = s => new Date(`${s.replace(' ', 'T')}Z`).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });   // o banco guarda em UTC
export const iniciais = nome => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');

// janelas ficam presas à moldura: dentro de uma seção, ficariam atrás da barra do topo
export function NaMoldura({ children }) {
  const { moldura } = useMembros();
  return moldura ? createPortal(children, moldura) : null;
}

// app: o site está aberto no aplicativo do aluno, que só assiste. Nada de edição, venda, comentários nem das outras ferramentas
export default function Shell({ app, user, areas, projetos, fonte, temaInicial, modoInicial, children }) {
  const [tema, setTemaS] = useState(temaInicial), [editando, setEditandoS] = useState(modoInicial), [moldura, setMoldura] = useState(null), [suporte, setSuporte] = useState(''), [panel, togglePanel] = usePainel('mm:mb:panel', user.master && !app);
  useEffect(() => { if (app) iniciar({ claro: tema === 'claro' }); }, [app, tema]);
  const setTema = useCallback(t => { cookie('mm_mb_tema', t); setTemaS(t); }, []);
  const setEditando = useCallback(v => { cookie('mm_mb_modo', v ? 'editar' : 'ver'); setEditandoS(v); }, []);
  const formulario = useRef(null);   // o modal de cadastro aberto, para a IA ler e preencher: { nivel, id, pai, valores(), aplicar() }
  // area: a que está aberta; nula para quem é aluno de várias e está vendo todas juntas. base: o início dela. editar: a pessoa está editando e manda aqui
  const rota = usePathname(), area = useMemo(() => areaDaRota(partesDe(rota), areas, projetos, !app && (user.master || editando)), [app, rota, areas, projetos, user.master, editando]);
  const base = area ? area.url : '/membros', editar = editando && !!area?.gere;
  const ctx = useMemo(() => ({ app, user, areas, area, base, editar, tema, setTema, editando, setEditando, moldura, setSuporte, formulario }), [app, user, areas, area, base, editar, tema, setTema, editando, setEditando, moldura]);
  return (
    <Ctx.Provider value={ctx}>
      <div ref={setMoldura} className={`mb-app ${fonte}${user.master && !app && panel ? ' panel-open' : ''}`} data-tema={tema} data-app={app || undefined}>
        <Suspense><Barra /></Suspense>
        {children}
        {!app && areas.some(a => a.gere) && <><Andamento /><Assistente /></>}
        {user.master && !app && <FeaturesPanel title="Funcionalidades da Academy" url="/api/funcionalidades/membros" levelKey="mm:mb:level" open={panel} onToggle={togglePanel} master editavel />}
        {suporte && !editar && <a className="mb-suporte" href={suporte} target="_blank" rel="noopener noreferrer" title="Falar com o suporte" aria-label="Falar com o suporte"><Icone n="suporte" t={24} /><i /></a>}
      </div>
    </Ctx.Provider>
  );
}

const LINKS = [['Início', null], ['Em andamento', 'andamento'], ['Novidades', 'novos'], ['Todos os cursos', 'todos']];
// fecha ao clicar fora, com Esc, com o voltar do Android e ao mudar de página
function useMenu() {
  const rota = usePathname(), [aberto, setAberto] = useState(false), ref = useRef(null);
  useEffect(() => { setAberto(false); }, [rota]);
  useEffect(() => {
    if (!aberto) return;
    const fora = e => { if (!ref.current?.contains(e.target)) setAberto(false); }, esc = e => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc);
    const solta = aoVoltar(() => setAberto(false));
    return () => { solta(); document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  return [aberto, setAberto, ref];
}

function Busca() {
  const { base } = useMembros(), rota = usePathname(), router = useRouter(), atual = useSearchParams().get('q') || '', vale = rota === base || rota === '/membros' ? atual : '';
  const [aberta, setAberta] = useState(!!vale), [texto, setTexto] = useState(vale), espera = useRef(0);
  useEffect(() => { if (!vale) { setTexto(''); setAberta(false); } }, [rota, vale]);   // saiu da busca por um link
  useEffect(() => () => clearTimeout(espera.current), []);
  const ir = v => router.replace(v.trim() ? `${base}?q=${encodeURIComponent(v.trim())}` : base);
  const buscar = v => { setTexto(v); clearTimeout(espera.current); if (v.trim()) espera.current = setTimeout(() => ir(v), 250); };
  const fechar = () => { clearTimeout(espera.current); setAberta(false); setTexto(''); if (vale) ir(''); };
  const aoFechar = useRef(fechar); useEffect(() => { aoFechar.current = fechar; });
  useEffect(() => (aberta ? aoVoltar(() => aoFechar.current()) : undefined), [aberta]);
  return (
    <div className={`mb-busca${aberta ? ' on' : ''}`}>
      <button type="button" className="mb-ic" aria-label="Buscar" aria-expanded={aberta} onClick={() => setAberta(true)}><Icone n="busca" t={20} /></button>
      {aberta && <><input autoFocus value={texto} placeholder="Cursos, aulas, temas" aria-label="Buscar cursos, módulos e aulas" onChange={e => buscar(e.target.value)} onKeyDown={e => e.key === 'Escape' && fechar()} />
        <button type="button" className="mb-ic" aria-label="Fechar a busca" onClick={fechar}><Icone n="x" t={16} /></button></>}
    </div>
  );
}

function Barra() {
  const { app, user, areas, area, base, editar, moldura, tema, setTema, editando, setEditando } = useMembros(), [trocar, setTrocar] = useState(false), [smtp, setSmtp] = useState(false);
  const rota = usePathname(), q = useSearchParams(), [menu, setMenu, menuRef] = useMenu();
  const links = onde => [...LINKS, ...(editar ? [['Vídeos', 'videos'], ['Produtos', 'produtos'], ['Alunos', 'alunos']] : [])].map(([t, f]) => <Link key={t} className={onde} href={f ? `${base}?filtro=${f}` : base} aria-current={(rota === base || (rota === '/membros' && area)) && !q.get('q') && q.get('filtro') === f ? 'page' : undefined} onClick={() => setMenu(false)}>{t}</Link>);
  return (
    <header className="mb-nav">
      <div className="mb-nav-e">
        <Link href={base} className="mb-logo" title={area?.nome}>{area?.nome || (app ? 'Academy' : 'LUMEN')}</Link>
        <nav aria-label="Academy">{links()}</nav>
      </div>
      <div className="mb-nav-d">
        {!app && (area ? area.gere : areas.some(a => a.minha)) && <div className="mb-modo" role="group" aria-label="Modo da Academy">
          <button type="button" aria-pressed={!editando} onClick={() => setEditando(false)}>Visualizar</button><button type="button" aria-pressed={editando} onClick={() => setEditando(true)}>Editar</button>
        </div>}
        <Busca />{!app && <Sino />}
        <div className="mb-menu" ref={menuRef}>
          <button type="button" className="mb-conta" aria-expanded={menu} aria-label="Minha conta" onClick={() => setMenu(!menu)}><span className="mb-avatar">{iniciais(user.nome)}</span><Icone n="baixo" t={16} className={menu ? 'vira' : ''} /></button>
          {menu && <div className="mb-drop">
            <div className="mb-drop-h"><span className="mb-avatar">{iniciais(user.nome)}</span><div><strong>{`${user.nome} ${user.sobrenome}`.trim()}</strong><small title={user.email}>{user.email}</small></div></div>
            {links('mb-so-cel')}
            {app ? areas.length > 1 && <Link href="/membros"><Icone n="trocar" t={16} /> Trocar de Academy</Link>
              : user.master ? <button type="button" onClick={() => { setMenu(false); setTrocar(true); }}><Icone n="trocar" t={16} /> Trocar de Academy</button>
              : areas.length > 1 && <>{!editar && !ehAluno(user) && <Link href="/membros" aria-current={area ? undefined : 'true'}><Icone n="grade" t={16} /> Todas as minhas Academies</Link>}{areas.map(a => <Link key={a.id} href={a.url} aria-current={area?.id === a.id ? 'true' : undefined}><Icone n="aula" t={16} /> <span>{a.nome}{a.minha && <small>minha Academy</small>}</span></Link>)}</>}
            <Link href="/membros/perfil"><Icone n="pessoa" t={16} /> Meu perfil</Link>
            {!app && areas.some(a => a.gere) && <button type="button" onClick={() => { setMenu(false); setSmtp(true); }}><Icone n="email" t={16} /> Meu e-mail de envio</button>}
            <button type="button" onClick={() => setTema(tema === 'claro' ? 'escuro' : 'claro')}><Icone n={tema === 'claro' ? 'lua' : 'sol'} t={16} /> {tema === 'claro' ? 'Tema escuro' : 'Tema claro'}</button>
            {(app ? [] : permitidas(user)).filter(f => f.id !== 'membros').map(f => <a key={f.id} href={f.href}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={f.d} /></svg> Abrir o {f.nome}</a>)}
            <button type="button" onClick={sair}><Icone n="sair" t={16} /> Sair da conta</button>
          </div>}
        </div>
      </div>
      {smtp && <SmtpModal onClose={() => setSmtp(false)} />}
      {trocar && <EscolherArea alvo={moldura} atual={area?.id} onClose={() => setTrocar(false)} />}
    </header>
  );
}

function Sino() {
  const { areas } = useMembros(), rota = usePathname();
  const [lista, setLista] = useState(null), [aberto, setAberto, ref] = useMenu(), novos = (lista || []).filter(a => a.novo).length;
  useEffect(() => { let off = false; call('/api/membros/avisos').then(l => !off && setLista(l), () => {}); return () => { off = true; }; }, [rota]);
  const alternar = () => {
    if (!aberto && novos) call('/api/membros/avisos', 'POST', { ate: lista[0].id }).catch(() => {});
    if (aberto) setLista(l => l?.map(a => ({ ...a, novo: false })));   // o destaque dura enquanto o painel está aberto
    setAberto(!aberto);
  };
  return (
    <div className="mb-menu" ref={ref}>
      <button type="button" className="mb-ic" aria-expanded={aberto} aria-label={novos ? `Notificações: ${novos} novas` : 'Notificações'} onClick={alternar}><Icone n="sino" t={20} />{novos > 0 && <i className="mb-ponto" />}</button>
      {aberto && <div className="mb-drop mb-avisos">
        <b>Notificações</b>
        {!lista?.length && <p>{areas.some(a => a.minha) ? 'Os comentários dos seus alunos aparecem aqui.' : 'As respostas aos seus comentários aparecem aqui.'}</p>}
        {lista?.map(a => <Link key={a.id} href={a.url} className={a.novo ? 'novo' : ''}><span><b>{a.nome}</b> {a.resposta ? 'respondeu' : 'comentou'} em {a.aula}</span>{a.texto && <em>{a.texto}</em>}<small>{quando(a.created_at)}</small></Link>)}
      </div>}
    </div>
  );
}
