'use client';
// Página do módulo: banner, player, conteúdo do curso, sobre, material da aula, comentários. Trocar de aula muda o endereço sem recarregar.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtSize, isEmptyHtml } from '@/lib/rich';
import { MINIMO, andamento, duracaoCurta, retomar } from '@/lib/membros-core';
import { call } from '../api';
import { Texto } from '../RichText';
import Comentarios from './Comentarios';
import Icone from './Icone';
import { CardCurso, CardModulo } from './Inicio';
import { Banner, Barrinha, Ferramentas, Linha, arquivo } from './Pecas';
import Player from './Player';
import { useMembros } from './Shell';
import { Sobre } from './Vitrine';

const TIPO = { texto: 'Texto', pdf: 'PDF', planilha: 'Planilha', documento: 'Documento', audio: 'Áudio', imagem: 'Imagem' };
export function Anexos({ lista }) {
  return (
    <ul className="mb-anexos">
      {lista.map(f => <li key={f.id}><Icone n="clipe" t={16} /><span title={f.nome}><b>{f.nome}</b><small>{TIPO[f.tipo]} · {fmtSize(f.tamanho)}</small></span>
        {f.tipo === 'audio' && <audio controls preload="none" src={arquivo(f.id)} />}
        {(f.tipo === 'pdf' || f.tipo === 'texto') && <a href={arquivo(f.id, /\.html?$/i.test(f.nome) ? '?view=1' : '')} target="_blank" rel="noopener noreferrer">Abrir</a>}
        <a href={arquivo(f.id, '?dl=1')} aria-label={`Baixar ${f.nome}`}>Baixar</a></li>)}
    </ul>
  );
}
const Temas = ({ l }) => { const { base } = useMembros(); return l.length ? <p className="mb-temas">{l.map(t => <Link key={t} href={`${base}?q=${encodeURIComponent(t)}`}>#{t}</Link>)}</p> : null; };

// busca e guarda por id; `versao` nova (a árvore mudou depois de uma edição) relê
function useDetalhe(url, versao) {
  const [r, setR] = useState({});
  useEffect(() => {
    if (!url) return;
    let off = false;
    call(url).then(d => !off && setR({ url, d }), e => !off && setR({ url, erro: e.message }));
    return () => { off = true; };
  }, [url, versao]);
  return r.url === url ? r : {};
}

export default function Modulo({ arvore, onde, editar, acoes }) {
  const { curso, categoria } = onde, [feito, setFeito] = useState({});   // progresso desta visita: id → { concluida, parte }
  useEffect(() => setFeito({}), [arvore]);
  const { base } = useMembros(), modulos = useMemo(() => categoria.modulos.map(m => ({ ...m, aulas: m.aulas.map(a => ({ ...a, ...feito[a.id] })) })), [categoria, feito]);
  const modulo = modulos.find(m => m.id === onde.modulo.id), aulas = modulos.filter(m => editar || !m.bloqueado).flatMap(m => m.aulas);
  const atual = onde.aula ? modulo.aulas.find(a => a.id === onde.aula.id) : retomar(modulo.aulas), k = aulas.findIndex(a => a.id === atual?.id);
  const [aberto, setAberto] = useState(modulo.id), [play, setPlay] = useState({ id: 0, n: 0 }), [erro, setErro] = useState(''), [marcando, setMarcando] = useState(false), alvo = useRef(null);
  const { d: aula, erro: erroAula } = useDetalhe(atual && `/api/membros/aulas/${atual.id}`, arvore), { d: texto } = useDetalhe(`/api/membros/modulos/${modulo.id}`, arvore);

  const assistir = id => { setPlay(p => ({ id, n: p.n + 1 })); alvo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  // endereço só do módulo: fixa a aula, para concluir esta não trocar a tela sozinha
  const url = atual?.url, semAula = !onde.aula && !!url, atualId = atual?.id;
  useEffect(() => {
    const tocar = window.location.hash === '#assistir'; if (!atualId || (!semAula && !tocar)) return;
    if (tocar) { setPlay(p => ({ id: atualId, n: p.n + 1 })); alvo.current?.scrollIntoView({ block: 'start' }); }
    // um instante depois: na primeira carga, o Next só passa a acompanhar o histórico após este efeito
    const t = setTimeout(() => window.history.replaceState(null, '', url + (tocar ? '' : window.location.hash)));
    return () => clearTimeout(t);
  }, [semAula, url, atualId]);
  useEffect(() => { setAberto(modulo.id); setErro(''); }, [modulo.id, atualId]);

  const ir = a => { if (a && a.id !== atual?.id) window.history.pushState(null, '', a.url); };
  const progresso = (id, p) => setFeito(f => ({ ...f, [id]: { concluida: p.concluida, parte: p.parte, visto: new Date().toISOString().slice(0, 19).replace('T', ' ') } }));
  const concluir = async () => {
    setMarcando(true); setErro('');
    try { progresso(atual.id, await call(`/api/membros/aulas/${atual.id}/concluir`, 'POST', { concluida: !atual.concluida })); } catch (e) { setErro(e.message); }
    setMarcando(false);
  };
  const trava = atual?.video && !atual.concluida && atual.parte < MINIMO - 1e-9;
  const a = andamento(modulo.aulas), segundos = modulo.aulas.reduce((s, x) => s + x.duracao, 0), imagem = modulo.headline || modulo.capa;
  const edModulo = { ...acoes, editar: (n, x) => acoes.editar(n, x, categoria.formato) };
  const outros = [...categoria.modulos.filter(m => m.id !== modulo.id).map(m => ({ ...m, formato: categoria.formato })), ...curso.categorias.filter(g => g.id !== categoria.id).flatMap(g => g.modulos.map(m => ({ ...m, formato: g.formato })))].slice(0, 18);
  const cursos = outros.length ? [] : arvore.flatMap(p => p.cursos).filter(c => c.id !== curso.id);
  const material = aula && (aula.resumo || aula.descricao || !isEmptyHtml(aula.conteudo) || aula.arquivos.length > 0 || aula.hashtags.length > 0);

  return (
    <main className="mb-modulo">
      <Banner imagem={imagem} alto>
        <Link className="mb-voltar" href={categoria.modulos.length > 1 ? categoria.url : base}><Icone n="volta" t={18} /> Voltar</Link>
        <span className="mb-sobre">{categoria.titulo}</span><h1>{modulo.titulo}</h1>{modulo.resumo && <p>{modulo.resumo}</p>}
        <div className="mb-meta"><span>{curso.ano}</span>{curso.nivel && <i>{curso.nivel}</i>}{modulos.length > 1 && <span>Módulo {modulos.indexOf(modulo) + 1} de {modulos.length}</span>}<span>{a.total} {a.total === 1 ? 'aula' : 'aulas'}</span>{segundos > 0 && <span>{duracaoCurta(segundos)}</span>}</div>
        {editar && <Ferramentas acoes={edModulo} nivel="modulo" item={onde.modulo} i={modulos.indexOf(modulo)} n={modulos.length} />}
        {atual && <div className="mb-acoes"><button type="button" className="mb-btn claro" onClick={() => assistir(atual.id)}><Icone n="play" t={18} /> {a.visto ? 'Continuar' : 'Começar'}</button></div>}
        {a.total > 0 && <div className="mb-banner-p"><Barrinha pct={a.pct} /><small>{a.pct}% concluído</small></div>}
      </Banner>

      <div className="mb-corpo">
        <div className="mb-principal" ref={alvo}>
          {!atual && <div className="mb-sem-video"><b>Nenhuma aula neste módulo ainda.</b>{editar && <button type="button" className="mb-btn cor" onClick={() => acoes.novo('aula', modulo.id)}><Icone n="mais" t={16} /> Nova aula</button>}</div>}
          {atual && <>
            {erroAula && <div className="mb-sem-video" role="alert"><b>{erroAula}</b></div>}
            {!aula && !erroAula && <div className="mb-player"><div className="mb-tela">{imagem && <img src={arquivo(imagem)} alt="" />}<span className="mb-tela-s" /><div className="mb-tela-i"><small>Carregando…</small><strong>{atual.titulo}</strong></div></div></div>}
            {aula?.video?.pronto && <Player key={`${aula.id}/${aula.video.id}`} aula={aula} info={`${modulo.titulo} · Aula ${modulo.aulas.indexOf(atual) + 1} de ${modulo.aulas.length}`} imagem={imagem} parte={atual.parte} iniciar={play.id === aula.id ? play.n : 0} onProgresso={p => progresso(aula.id, p)} />}
            {aula?.video && !aula.video.pronto && <div className="mb-sem-video" role="status"><small>{modulo.titulo} · Aula {modulo.aulas.indexOf(atual) + 1} de {modulo.aulas.length}</small><b>{atual.titulo}</b><span>O vídeo desta aula está sendo preparado. Volte em alguns minutos.</span></div>}
            {aula && !aula.video && <div className="mb-sem-video"><small>{modulo.titulo} · Aula {modulo.aulas.indexOf(atual) + 1} de {modulo.aulas.length}</small><b>{atual.titulo}</b><span>Esta aula não tem vídeo. O material está logo abaixo.</span></div>}
            <div className="mb-passos">
              <button type="button" className="mb-btn" disabled={k < 1} onClick={() => ir(aulas[k - 1])}><Icone n="esq" t={17} /> Anterior</button>
              <button type="button" className={`mb-btn${atual.concluida ? ' ok' : ''}`} disabled={marcando || trava} title={trava ? `Assista pelo menos ${MINIMO * 100}% do vídeo para concluir` : undefined} aria-pressed={atual.concluida} onClick={concluir}><Icone n={atual.concluida ? 'feito' : trava ? 'cadeado' : 'circulo'} t={17} /> {atual.concluida ? 'Aula concluída' : 'Marcar como concluída'}</button>
              <button type="button" className="mb-btn cor" disabled={k < 0 || k >= aulas.length - 1} onClick={() => ir(aulas[k + 1])}>Próxima <Icone n="dir" t={17} /></button>
            </div>
            {erro && <p className="mb-erro" role="alert">{erro}</p>}
            {material && <section className="mb-painel"><h2>Nesta aula</h2>
              {aula.resumo && <p className="mb-texto forte">{aula.resumo}</p>}{aula.descricao && <p className="mb-texto">{aula.descricao}</p>}
              {!isEmptyHtml(aula.conteudo) && <Texto html={aula.conteudo} />}
              {aula.arquivos.length > 0 && <><h3>Material da aula</h3><Anexos lista={aula.arquivos} /></>}<Temas l={aula.hashtags} /></section>}
          </>}
          {(modulo.descricao || !isEmptyHtml(texto?.conteudo)) && <section className="mb-painel"><h2>Sobre o módulo</h2>{modulo.descricao && <p className="mb-texto">{modulo.descricao}</p>}{!isEmptyHtml(texto?.conteudo) && <Texto html={texto.conteudo} />}</section>}
          <Sobre c={curso} temas={modulo.hashtags} />
          {atual && !erroAula && <Comentarios key={atual.id} aulaId={atual.id} />}
        </div>

        <aside className="mb-lado" aria-label="Conteúdo do curso">
          <h2>Conteúdo do curso</h2>
          {modulos.map((m, i) => {
            const trancado = m.bloqueado && !editar, on = aberto === m.id && !trancado, p = andamento(m.aulas);
            return (
              <section key={m.id} className={`${on ? 'on' : ''}${m.bloqueado ? ' off' : ''}`}>
                <button type="button" className="mb-lado-h" aria-expanded={on} disabled={trancado} title={trancado ? 'Indisponível no momento' : undefined} onClick={() => setAberto(on ? null : m.id)}>
                  <span><small>Módulo {i + 1}</small><b>{m.titulo}</b></span>
                  {m.bloqueado ? <Icone n="cadeado" t={16} /> : <em>{p.total > 0 && p.feitas === p.total && <Icone n="certo" t={14} />}{p.feitas}/{p.total}</em>}{!trancado && <Icone n="baixo" t={18} className={on ? 'vira' : ''} />}
                </button>
                {on && <ul>
                  {m.aulas.map((x, j) => <li key={x.id}>
                    <button type="button" className={`mb-aula${x.id === atual?.id ? ' on' : ''}`} aria-current={x.id === atual?.id ? 'true' : undefined} onClick={() => ir(x)}>
                      <Icone n={x.concluida ? 'feito' : x.id === atual?.id ? 'aula' : 'circulo'} t={18} className={x.concluida ? 'ok' : x.id === atual?.id ? 'cor' : ''} /><span>{x.titulo}{x.concluida && <i className="mb-so-leitor"> (concluída)</i>}</span>{x.duracao > 0 && <small>{duracaoCurta(x.duracao)}</small>}
                    </button>
                    {editar && <Ferramentas acoes={acoes} nivel="aula" item={x} i={j} n={m.aulas.length} />}
                  </li>)}
                  {!m.aulas.length && !editar && <li className="mb-lado-v">Nenhuma aula ainda.</li>}
                  {editar && <li><button type="button" className="mb-aula nova" onClick={() => acoes.novo('aula', m.id)}><Icone n="mais" t={18} /><span>Nova aula</span></button></li>}
                </ul>}
              </section>
            );
          })}
          {editar && <button type="button" className="mb-aula nova" onClick={() => acoes.novo('modulo', categoria.id, categoria.formato)}><Icone n="mais" t={18} /><span>Novo módulo</span></button>}
        </aside>
      </div>
      {(outros.length > 0 || cursos.length > 0) && <div className="mb-linhas"><Linha titulo="Mais como este">{[...outros.map(m => <CardModulo key={`m${m.id}`} m={m} editar={editar} />), ...cursos.map(c => <CardCurso key={`c${c.id}`} c={c} />)]}</Linha></div>}
    </main>
  );
}
