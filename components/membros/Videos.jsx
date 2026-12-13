'use client';
// Vídeos da Academy (modo Editar): envio em massa para a Bunny, com fila e progresso, e a biblioteca: ver, editar, trocar o arquivo, apagar e vincular às aulas.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmtSize } from '@/lib/rich';
import { MAX, mesmaDuracao, relogio, sugerirPares } from '@/lib/membros-core';
import { call } from '../api';
import { Confirm, Modal } from '../roadmap/Modals';
import Icone from './Icone';
import { Barrinha } from './Pecas';
import { NaMoldura, useMembros } from './Shell';
import { ACEITA, API, adicionar, cancelar, esquecer, limpar, repetir, resumo, useEnvios } from './envios';
import { criarVideo } from './video';

const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), ordem = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' }).compare;
const tamanho = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : fmtSize(n));
const falta = s => (s == null || !Number.isFinite(s) ? '' : s < 60 ? 'menos de 1 min' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)}h ${Math.round(s % 3600 / 60)}min`);
export const situacaoDe = v => (v.situacao === 'pronto' ? 'Pronto' : v.situacao === 'erro' ? 'Com erro' : v.situacao === 'enviando' ? 'Enviando' : v.encode ? `Processando ${v.encode}%` : 'Processando');

// a biblioteca da Academy; relê quando um envio termina e, enquanto houver o que esperar, a cada 5 segundos
export function useBiblioteca(area) {
  const [r, setR] = useState(null), [erro, setErro] = useState(''), envios = useEnvios(), feitos = envios.filter(x => x.estado === 'feito').length, criados = envios.filter(x => x.video).length, vez = useRef(0);
  // só a leitura mais nova vale: uma resposta atrasada não desfaz na tela o que acabou de ser salvo
  const ler = useCallback(() => { const n = ++vez.current; return call(`${API}?area=${area}`).then(d => { if (n === vez.current) { setR(d); setErro(''); } }, e => { if (n === vez.current) setErro(e.message); }); }, [area]);
  useEffect(() => { ler(); }, [ler, feitos, criados]);
  const esperando = !!r?.videos.some(v => v.situacao === 'processando' || v.troca?.situacao === 'processando');
  useEffect(() => { if (!esperando) return; const t = setInterval(() => { if (!document.hidden) ler(); }, 5000); return () => clearInterval(t); }, [esperando, ler]);
  return { biblioteca: r, erro, ler, envios };
}

const ABAS = [['enviados', 'Vídeos enviados'], ['vincular', 'Vincular aulas e vídeos']];
// os filtros e a aba sobrevivem ao recarregar, nesta aba do navegador. Curso ou módulo que não existe mais é ignorado
const SEM_FILTRO = { pasta: '', modulo: '', busca: '', livres: false, semVideo: false };
const chaveFiltro = area => `mm_videos_filtro_${area}`;
function lerFiltro(area, cursos) {
  let f = null; try { f = JSON.parse(sessionStorage.getItem(chaveFiltro(area))); } catch { /* no servidor, ou sem armazenamento */ }
  const curso = cursos.find(c => String(c.id) === f?.pasta), modulo = modulosDe(curso).some(m => String(m.id) === f?.modulo);
  return { pasta: curso || f?.pasta === '0' ? f.pasta : '', modulo: modulo ? f.modulo : '', busca: typeof f?.busca === 'string' ? f.busca : '', livres: f?.livres === true, semVideo: f?.semVideo === true, aba: f?.aba === 'vincular' ? 'vincular' : 'enviados' };
}

export default function Videos({ arvore }) {
  const { area, base } = useMembros(), { biblioteca, erro: erroLer, ler, envios } = useBiblioteca(area.id), cursos = arvore.flatMap(p => p.cursos);
  const [filtro, setFiltro] = useState(() => lerFiltro(area.id, cursos)), { pasta, modulo, busca, livres, semVideo, aba } = filtro, filtrar = x => setFiltro(f => ({ ...f, ...x })), filtrado = Object.keys(SEM_FILTRO).some(k => filtro[k] !== SEM_FILTRO[k]);
  useEffect(() => { try { sessionStorage.setItem(chaveFiltro(area.id), JSON.stringify(filtro)); } catch { /* sem armazenamento: só não lembra */ } }, [area.id, filtro]);
  const [lote, setLote] = useState(0), [dlg, setDlg] = useState(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [sobre, setSobre] = useState(false);
  const entrada = useRef(null), alvo = useRef(null), todos = biblioteca?.videos || [], ativos = new Set(envios.filter(x => x.estado !== 'feito').map(x => x.video).filter(Boolean));

  // alvo.current: { substitui } ou { continua } quando o arquivo é para um vídeo que já existe; nulo = vídeos novos
  const escolher = a => { alvo.current = a; entrada.current.multiple = !a; entrada.current.click(); };
  const receber = arquivos => {
    const a = alvo.current; alvo.current = null; setErro(''); setAviso(''); if (!arquivos.length) return;
    const destino = a?.substitui ? { substitui: a.substitui.id } : { area: area.id, curso: Number(pasta) || null }, op = { base: `${base}?filtro=videos` };
    if (a?.continua) {
      const v = a.continua; if (arquivos[0].name !== v.arquivo || arquivos[0].size !== v.tamanho) return setErro(`Para continuar, escolha o mesmo arquivo: “${v.arquivo}” (${tamanho(v.tamanho)}). Para enviar outro, apague este envio.`);
      op.continua = () => v;
    }
    let lista = arquivos;
    if (!a) {
      // o mesmo arquivo de novo: o que já está na biblioteca não sobe outra vez, e o que ficou pela metade continua
      const mesmo = f => todos.find(v => v.arquivo === f.name && v.tamanho === f.size), jaTem = arquivos.filter(f => ['pronto', 'processando'].includes(mesmo(f)?.situacao));
      lista = arquivos.filter(f => !jaTem.includes(f)); op.continua = f => { const v = mesmo(f); return v?.situacao === 'enviando' ? v : null; };
      if (jaTem.length) setAviso(jaTem.length === 1 ? `“${jaTem[0].name}” já está na biblioteca e não foi enviado de novo.` : `${jaTem.length} arquivos já estão na biblioteca e não foram enviados de novo.`);
    }
    const { recusados } = adicionar(lista, destino, op); if (recusados.length) setErro(recusados.slice(0, 5).join(' ') + (recusados.length > 5 ? ` E mais ${recusados.length - 5}.` : ''));
  };
  const soltar = e => { e.preventDefault(); setSobre(false); alvo.current = null; receber([...e.dataTransfer.files]); };

  const curso = cursos.find(c => c.id === Number(pasta)), modulos = modulosDe(curso), doModulo = modulo && new Set(modulos.find(m => m.id === Number(modulo))?.aulas.map(a => a.id));
  // com um módulo escolhido: os vídeos das aulas dele e os do curso que ainda não têm aula, para um vídeo recém-enviado não sumir
  const naPasta = v => !pasta || (pasta === '0' ? !v.curso : v.curso === Number(pasta)), q = semAcento(busca.trim());
  const vistos = todos.filter(v => (doModulo ? v.aulas.some(a => doModulo.has(a.id)) || (!v.aulas.length && naPasta(v)) : naPasta(v)) && (!livres || !v.aulas.length) && (!q || semAcento(`${v.titulo} ${v.arquivo} ${v.aulas.map(a => a.titulo).join(' ')}`).includes(q)));
  const grupos = [...cursos.map(c => [c.id, c.titulo]), [null, 'Sem curso']].map(([id, t]) => [id, t, vistos.filter(v => v.curso === id).sort((a, b) => ordem(a.titulo, b.titulo))]).filter(x => x[2].length);
  const semAula = todos.filter(v => !v.aulas.length && ['pronto', 'processando'].includes(v.situacao)).length;

  return (
    <main className="mb-edicao">
      <div className="mb-ed-topo"><div><h1>Vídeos</h1><p>Envie os vídeos de {area.nome} e depois vincule cada um à sua aula. Cada curso tem a sua pasta.</p></div>
        {biblioteca?.ligada && <button type="button" className="mb-btn cor" disabled={!todos.length || !cursos.length} onClick={() => setDlg({ k: 'atribuir' })}><Icone n="aula" t={16} /> Vincular aulas e vídeos{semAula > 0 ? ` (${semAula})` : ''}</button>}</div>
      <div className="mb-videos">
        {(erro || erroLer) && <p className="mb-erro" role="alert">{erro || erroLer}</p>}{aviso && <p className="mb-aviso" role="status">{aviso}</p>}
        {!biblioteca && !erroLer && <p className="mb-vazio">Carregando…</p>}
        {biblioteca && !biblioteca.ligada && <p className="mb-vazio">O envio de vídeos ainda não foi configurado neste servidor. Peça ao administrador para preencher as variáveis BUNNY_ do arquivo .env.</p>}
        {biblioteca?.ligada && <>
          <div className="mb-vfiltros">
            <label>Cursos<select value={pasta} onChange={e => filtrar({ pasta: e.target.value, modulo: '' })}><option value="">Todos</option>{cursos.map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}<option value="0">Sem curso</option></select></label>
            <label>Módulos<select value={modulo} disabled={!curso} onChange={e => filtrar({ modulo: e.target.value })}><option value="">{curso ? 'Todos' : 'Escolha um curso'}</option>{curso?.categorias.filter(g => g.modulos.length).map(g => <optgroup key={g.id} label={g.titulo}>{g.modulos.map(m => <option key={m.id} value={m.id}>{m.titulo}{m.aulas.length ? '' : ' (sem aulas)'}</option>)}</optgroup>)}</select></label>
            <label>Pesquisar<input type="search" value={busca} placeholder="Título, arquivo ou aula" onChange={e => filtrar({ busca: e.target.value })} /></label>
            <label className="mb-vcheck"><input type="checkbox" checked={livres} onChange={e => filtrar({ livres: e.target.checked })} /> Só os vídeos que não têm aula</label>
            <label className={`mb-vcheck${aba === 'vincular' ? '' : ' off'}`} title={aba === 'vincular' ? undefined : 'Vale na aba “Vincular aulas e vídeos”'}><input type="checkbox" checked={semVideo} disabled={aba !== 'vincular'} onChange={e => filtrar({ semVideo: e.target.checked })} /> Só aulas que não têm vídeo</label>
            <button type="button" className="mb-btn cor fino" disabled={!filtrado} onClick={() => filtrar(SEM_FILTRO)}><Icone n="x" t={14} /> Limpar filtros</button>
          </div>
          <div className={`mb-solta${sobre ? ' on' : ''}`} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setSobre(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSobre(false); }} onDrop={soltar}>
            <div><b>Arraste os vídeos para cá</b><small>Vão para a pasta {Number(pasta) ? <strong>{curso?.titulo}</strong> : <><strong>Sem curso</strong>. Escolha um curso em “Cursos” para enviar direto para ele</>}. Envie todos os seus vídeos e aguarde até que eles sejam transferidos para o servidor.</small></div>
            <button type="button" className="mb-btn" onClick={() => escolher(null)}><Icone n="enviar" t={16} /> Escolher e enviar vídeos</button>
          </div>
          <input ref={entrada} type="file" multiple hidden accept={ACEITA} onChange={e => { const l = [...e.target.files]; e.target.value = ''; receber(l); }} />
          <Painel envios={envios} onCancelar={x => setDlg({ k: 'cancelar', x })} />
          <div className="mb-abas" role="tablist" aria-label="Vídeos">{ABAS.map(([id, nome]) => <button key={id} type="button" role="tab" id={`aba-${id}`} aria-controls="mb-aba" aria-selected={aba === id} onClick={() => filtrar({ aba: id })}>{nome}</button>)}</div>
          <div id="mb-aba" role="tabpanel" aria-labelledby={`aba-${aba}`}>
          {aba === 'vincular' ? <Vincular key={lote} area={area} curso={curso} modulos={modulos} modulo={Number(modulo)} videos={todos} q={q} livres={livres} semVideo={semVideo} ler={ler} /> : <>
          {!grupos.length && <p className="mb-vazio">{todos.length ? 'Nenhum vídeo com este filtro.' : 'Nenhum vídeo ainda.'}</p>}
          {grupos.map(([id, t, l]) => <section key={id ?? 0} aria-label={t}><h2>{t} <small>{l.length} {l.length === 1 ? 'vídeo' : 'vídeos'}</small></h2>
            <ul className="mb-vlista">{l.map(v => <Linha key={v.id} v={v} subindo={ativos.has(v.id)} trocando={v.troca && ativos.has(v.troca.id)} abrir={setDlg} escolher={escolher} />)}</ul></section>)}
          </>}
          </div>
        </>}
      </div>
      {dlg && <NaMoldura>
        {dlg.k === 'ver' && <Ver v={dlg.v} onClose={() => setDlg(null)} />}
        {dlg.k === 'editar' && <Editar v={dlg.v} cursos={cursos} onSalvo={() => { setDlg(null); ler(); }} onClose={() => setDlg(null)} />}
        {dlg.k === 'atribuir' && <Atribuir area={area} cursos={cursos} videos={todos} inicial={Number(pasta)} onSalvo={n => { setDlg(null); setLote(x => x + 1); setErro(''); setAviso(n === 1 ? '1 aula recebeu o vídeo.' : `${n} aulas receberam os vídeos.`); ler(); }} onClose={() => setDlg(null)} />}
        {dlg.k === 'trocar' && <Confirm title={`Trocar o arquivo de “${dlg.v.titulo}”?`} label="Escolher o arquivo" onConfirm={async () => escolher({ substitui: dlg.v })} onClose={() => setDlg(null)}
          text="O vídeo atual continua no ar até o novo ficar pronto. Depois ele é apagado, e o novo assume todas as aulas. O progresso dos alunos é mantido se a duração for praticamente a mesma; se mudar, volta a zero." />}
        {dlg.k === 'cancelar' && <Confirm title="Cancelar este envio?" label="Cancelar o envio" onConfirm={async () => { await cancelar(dlg.x.k); ler(); }} onClose={() => setDlg(null)} text={`“${dlg.x.nome}” para de subir, e o que já foi enviado é apagado.`} />}
        {dlg.k === 'apagar' && <Confirm title={`Apagar “${dlg.v.titulo}”?`} label="Apagar" onConfirm={async () => { await call(`${API}/${dlg.v.id}${dlg.v.aulas.length ? '?emUso=1' : ''}`, 'DELETE'); esquecer(dlg.v.id); if (dlg.v.troca) esquecer(dlg.v.troca.id); ler(); }} onClose={() => setDlg(null)}
          text={`O vídeo sai da biblioteca e da Bunny. Não dá para desfazer.${dlg.v.aulas.length ? ` ${dlg.v.aulas.length === 1 ? 'Esta aula fica' : 'Estas aulas ficam'} sem vídeo, e o tempo assistido volta a zero: ${dlg.v.aulas.slice(0, 8).map(a => `“${a.titulo}”`).join(', ')}${dlg.v.aulas.length > 8 ? ` e mais ${dlg.v.aulas.length - 8}` : ''}. Para só substituir o vídeo, use “Trocar o arquivo”.` : ''}`} />}
      </NaMoldura>}
    </main>
  );
}

/* ---------- envios em andamento ---------- */
const ESTADO = { fila: 'Na fila', preparando: 'Preparando…', feito: 'Enviado' };
export function Envio({ x, onCancelar }) {
  const pct = Math.min(x.estado === 'feito' ? 100 : 99, Math.floor(x.enviado / x.tamanho * 100));
  return (
    <li className={x.estado}>
      <div><b title={x.nome}>{x.nome}</b><small>{x.estado === 'enviando' ? `${pct}% · ${tamanho(x.enviado)} de ${tamanho(x.tamanho)}${x.vel ? ` · ${tamanho(x.vel)}/s` : ''}` : x.estado === 'erro' ? x.erro : `${ESTADO[x.estado]} · ${tamanho(x.tamanho)}`}</small></div>
      {x.estado === 'erro' && <button type="button" className="mb-btn fino" onClick={() => repetir(x.k)}>Tentar de novo</button>}
      {x.estado === 'feito' ? <Icone n="feito" t={18} /> : <button type="button" className="mb-ic" title="Cancelar" aria-label={`Cancelar o envio de ${x.nome}`} onClick={() => onCancelar(x)}><Icone n="x" t={14} /></button>}
      <span role="progressbar" aria-label={x.nome} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><Barrinha pct={pct} /></span>
    </li>
  );
}
export const NaoFeche = () => <p className="mb-naofeche" role="alert"><Icone n="alerta" t={20} /><span><b>Não feche nem recarregue esta página.</b> O envio para se ela for fechada. Você pode navegar pela Academy normalmente.</span></p>;
function Painel({ envios, onCancelar }) {
  if (!envios.length) return null;
  const r = resumo(envios), peso = { enviando: 0, preparando: 1, erro: 2, fila: 3, feito: 4 };
  return (
    <section className={`mb-envios${r.ativos || r.erros ? '' : ' ok'}`} aria-label="Envios">
      {r.ativos > 0 && <NaoFeche />}
      <header><b>{r.ativos ? `Enviando: ${r.feitos} de ${r.n} ${r.n === 1 ? 'vídeo' : 'vídeos'}` : r.erros ? `${r.erros} ${r.erros === 1 ? 'envio falhou' : 'envios falharam'}` : 'Tudo enviado'}</b>
        <small>{r.ativos > 0 && [`${r.pct}%`, `${tamanho(r.enviado)} de ${tamanho(r.total)}`, r.vel > 0 && `${tamanho(r.vel)}/s`, falta(r.falta) && `faltam ${falta(r.falta)}`].filter(Boolean).join(' · ')}</small>
        {r.feitos > 0 && <button type="button" onClick={limpar}>Limpar enviados</button>}</header>
      <span role="progressbar" aria-label="Progresso geral" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct}><Barrinha pct={r.pct} /></span>
      <ul>{[...envios].sort((a, b) => peso[a.estado] - peso[b.estado] || a.k - b.k).map(x => <Envio key={x.k} x={x} onCancelar={onCancelar} />)}</ul>
    </section>
  );
}

/* ---------- um vídeo da biblioteca ---------- */
function Linha({ v, subindo, trocando, abrir, escolher }) {
  const parado = v.situacao === 'enviando' && !subindo, t = v.troca, quem = t || v;
  const botao = (n, rotulo, onClick, extra) => <button type="button" title={rotulo} aria-label={`${rotulo}: ${v.titulo}`} onClick={onClick} {...extra}><Icone n={n} t={15} /></button>;
  return (
    <li>
      <span className="mb-vmini">{v.miniatura ? <img src={v.miniatura} alt="" loading="lazy" /> : <Icone n="video" t={22} />}{v.duracao > 0 && <i>{relogio(v.duracao)}</i>}</span>
      <div className="mb-vinfo"><b>{v.titulo}</b>
        <small>{v.arquivo} · {tamanho(v.tamanho)}</small>
        <small className={`mb-vsit ${parado ? 'erro' : v.situacao}`}>{parado ? 'Envio interrompido.' : situacaoDe(v)}{v.erro && `: ${v.erro}`}{parado && <button type="button" onClick={() => escolher({ continua: v })}>Continuar</button>}</small>
        {t && <small className={`mb-vsit ${t.situacao === 'erro' || (t.situacao === 'enviando' && !trocando) ? 'erro' : 'processando'}`}>Arquivo novo: {t.situacao === 'enviando' && !trocando ? 'envio interrompido.' : situacaoDe(t).toLowerCase()}{t.erro && `. ${t.erro}`}{t.situacao === 'enviando' && !trocando && <button type="button" onClick={() => escolher({ continua: quem })}>Continuar</button>}</small>}
      </div>
      <div className="mb-vaulas">{v.aulas.length ? v.aulas.slice(0, 3).map(a => <span key={a.id} title={`${a.curso} · ${a.titulo}`}>{a.titulo}</span>) : <small>Sem aula</small>}{v.aulas.length > 3 && <small>e mais {v.aulas.length - 3}</small>}</div>
      <span className="mb-ferr" role="group" aria-label={`Ações de ${v.titulo}`}>
        {botao('play', 'Assistir', () => abrir({ k: 'ver', v }), { disabled: v.situacao !== 'pronto' })}{botao('lapis', 'Editar título e curso', () => abrir({ k: 'editar', v }))}
        {botao('trocar', 'Trocar o arquivo', () => abrir({ k: 'trocar', v }), { disabled: subindo || trocando })}{botao('lixo', 'Apagar', () => abrir({ k: 'apagar', v }), { className: 'del' })}
      </span>
    </li>
  );
}

export function Previa({ id }) {
  const caixa = useRef(null), [erro, setErro] = useState('');
  useEffect(() => { setErro(''); const p = criarVideo('bunny', caixa.current, { url: () => call(`${API}/${id}/player`), tocar: false, onErro: setErro }); return () => p.destruir(); }, [id]);
  return <><div ref={caixa} className="mb-video" />{erro && <p className="warn" role="alert">{erro}</p>}</>;
}
const Ver = ({ v, onClose }) => <Modal title={v.titulo} onClose={onClose} wide className="mb-modal"><div className="mb-vver"><Previa id={v.id} /></div></Modal>;

function Editar({ v, cursos, onSalvo, onClose }) {
  const [titulo, setTitulo] = useState(v.titulo), [curso, setCurso] = useState(v.curso ?? ''), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const salvar = async e => { e.preventDefault(); setBusy(true); setErro(''); try { await call(`${API}/${v.id}`, 'PATCH', { titulo, curso: Number(curso) || null }); onSalvo(); } catch (x) { setErro(x.message); setBusy(false); } };
  return (
    <Modal title="Editar vídeo" onClose={onClose} busy={busy} className="mb-modal">
      <form className="mb-aluno-f" onSubmit={salvar}>
        <div className="rm-form mb-form">
          <label>Título<input autoFocus required maxLength={MAX.titulo} disabled={busy} value={titulo} onChange={e => setTitulo(e.target.value)} /><small>Só aparece aqui na biblioteca. O aluno vê o título da aula.</small></label>
          <label>Curso (pasta)<select value={curso} disabled={busy} onChange={e => setCurso(e.target.value)}>{(!v.curso || !v.aulas.length) && <option value="">Sem curso</option>}{cursos.map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}</select></label>
        </div>
        {erro && <p className="warn" role="alert">{erro}</p>}
        <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy || !titulo.trim()}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- vincular: as aulas de um lado, o vídeo de cada uma do outro; salva ao escolher ---------- */
const modulosDe = curso => curso?.categorias.flatMap(g => g.modulos.map(m => ({ ...m, categoria: g.titulo }))) || [];
const prontosDe = videos => videos.filter(v => ['pronto', 'processando'].includes(v.situacao)).sort((a, b) => ordem(a.titulo, b.titulo));
// os vídeos no select: primeiro os do curso, depois os sem curso e os dos outros
function Opcoes({ videos, curso, atual }) {
  const grupo = (t, l) => l.length > 0 && <optgroup label={t}>{l.map(v => <option key={v.id} value={v.id}>{v.titulo}{v.duracao ? ` (${relogio(v.duracao)})` : ''}{v.aulas.length && v.id !== atual ? ' · já em uso' : ''}</option>)}</optgroup>;
  return <>{grupo(curso.titulo, videos.filter(v => v.curso === curso.id))}{grupo('Sem curso', videos.filter(v => !v.curso))}{grupo('Outros cursos', videos.filter(v => v.curso && v.curso !== curso.id))}</>;
}
function Vincular({ area, curso, modulos, modulo, videos, q, livres, semVideo, ler }) {
  // feito: { [aula]: { valor, estado: 'salvando' | 'ok' | 'erro', erro } }, o que foi escolhido agora
  const router = useRouter(), [feito, setFeito] = useState({}), [pede, setPede] = useState(null), prontos = useMemo(() => prontosDe(videos), [videos]);
  const daAula = useMemo(() => new Map(videos.flatMap(v => v.aulas.map(a => [a.id, v]))), [videos]);
  // a aula recém-vinculada continua na lista, para conferir ou corrigir, até o filtro mudar
  useEffect(() => setFeito(f => Object.fromEntries(Object.entries(f).filter(([, x]) => x.estado !== 'ok'))), [curso?.id, modulo, semVideo]);
  if (!curso) return <p className="mb-vazio">Escolha um curso em “Cursos”, no alto da página, para ver as aulas.</p>;
  const atual = a => daAula.get(a.id)?.id ?? (a.video ? 'fora' : '');
  const salvar = async (a, valor) => {
    const marca = x => setFeito(f => ({ ...f, [a.id]: { valor, ...x } })); marca({ estado: 'salvando' });
    try {
      if (valor) await call(`${API}/atribuir`, 'POST', { area: area.id, pares: [{ aula: a.id, video: valor }] });
      else { const fd = new FormData(); fd.append('dados', JSON.stringify({ video_url: '' })); await call(`/api/membros/itens/aula/${a.id}`, 'PATCH', fd); }
    } catch (e) { marca({ estado: 'erro', erro: e.message }); return; }
    await ler(); router.refresh(); marca({ estado: 'ok' });
  };
  // vincula direto; só pergunta quando a mudança zera o progresso de quem já assistiu
  const escolher = (a, valor, antes) => {
    if (valor === antes) return; const novo = prontos.find(v => v.id === valor), duracao = daAula.get(a.id)?.duracao || a.duracao;
    if (antes && !(novo && mesmaDuracao(duracao, novo.duracao))) setPede({ a, valor, novo }); else salvar(a, valor);
  };
  const lista = modulos.filter(m => !modulo || m.id === modulo).map(m => ({ ...m, aulas: m.aulas.filter(a => (!semVideo || !atual(a) || feito[a.id]) && (!q || semAcento(`${a.titulo} ${daAula.get(a.id)?.titulo || ''}`).includes(q))) })).filter(m => m.aulas.length);
  const total = modulos.filter(m => !modulo || m.id === modulo).reduce((n, m) => n + m.aulas.length, 0);
  return (
    <>
      {!lista.length && <p className="mb-vazio">{!total ? `Este ${modulo ? 'módulo' : 'curso'} ainda não tem aulas.` : q ? 'Nenhuma aula com este filtro.' : `Todas as aulas deste ${modulo ? 'módulo' : 'curso'} já têm vídeo.`}</p>}
      {lista.map(m => <section key={m.id} className="mb-vinc" aria-label={m.titulo}><h2>{m.titulo} <small>{m.categoria}</small></h2>
        <div className="mb-vinc-t" aria-hidden="true"><span>Aulas</span><span>Vídeos</span></div>
        <ul>{m.aulas.map(a => {
          const f = feito[a.id], valor = f && f.estado !== 'erro' ? f.valor : atual(a);
          return (
            <li key={a.id}><label htmlFor={`vinc-${a.id}`}>{a.titulo}</label>
              <div><select id={`vinc-${a.id}`} value={valor} disabled={f?.estado === 'salvando'} className={valor ? 'on' : ''} onChange={e => escolher(a, Number(e.target.value) || '', valor)}>
                <option value="">{valor ? 'Sem vídeo' : 'Escolha o vídeo'}</option>{valor === 'fora' && <option value="fora">Vídeo do YouTube</option>}
                <Opcoes curso={curso} atual={valor} videos={prontos.filter(v => !livres || !v.aulas.length || v.id === valor)} /></select>
                <small role="status" className={f?.estado}>{f && (f.estado === 'salvando' ? 'Salvando…' : f.estado === 'erro' ? f.erro : f.valor ? 'Vinculado' : 'Vídeo retirado da aula')}</small></div></li>
          );
        })}</ul></section>)}
      {pede && <NaMoldura><Confirm title={pede.novo ? `Trocar o vídeo de “${pede.a.titulo}”?` : `Tirar o vídeo de “${pede.a.titulo}”?`} label={pede.novo ? 'Trocar' : 'Tirar'} onConfirm={async () => { salvar(pede.a, pede.valor); }} onClose={() => setPede(null)}
        text={pede.novo ? `“${pede.novo.titulo}” tem outra duração, então o tempo que os alunos já assistiram nesta aula volta a zero.` : 'A aula fica sem vídeo, e o tempo que os alunos já assistiram volta a zero. O vídeo continua na biblioteca.'} /></NaMoldura>}
    </>
  );
}

/* ---------- atribuir em massa ---------- */
function Atribuir({ area, cursos, videos, inicial, onSalvo, onClose }) {
  const router = useRouter(), prontos = useMemo(() => prontosDe(videos), [videos]);
  // começa pelo curso filtrado ou pelo que tem mais vídeos sem aula
  const [cursoId, setCursoId] = useState(() => inicial || [...cursos].sort((a, b) => prontos.filter(v => v.curso === b.id && !v.aulas.length).length - prontos.filter(v => v.curso === a.id && !v.aulas.length).length)[0].id);
  const [comVideo, setComVideo] = useState(false), [busy, setBusy] = useState(false), [erro, setErro] = useState('');
  const curso = cursos.find(c => c.id === cursoId), modulos = useMemo(() => modulosDe(curso), [curso]), aulas = modulos.flatMap(m => m.aulas);
  const sugerir = () => sugerirPares(prontos.filter(v => !v.aulas.length && (v.curso === cursoId || !v.curso)), modulos.map(m => m.aulas), aulas.filter(a => !a.video).map(a => a.id));
  const [pares, setPares] = useState({}), [sugeridos, setSugeridos] = useState({});
  useEffect(() => { const s = sugerir(); setPares(s); setSugeridos(s); }, [cursoId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const escolhidos = Object.entries(pares).filter(([a, v]) => v && aulas.some(x => x.id === Number(a))), vezes = v => escolhidos.filter(([, x]) => x === v).length;
  const usado = id => videos.find(v => v.aulas.some(a => a.id === id))?.titulo;
  const salvar = async () => { setBusy(true); setErro(''); try { const r = await call(`${API}/atribuir`, 'POST', { area: area.id, pares: escolhidos.map(([aula, video]) => ({ aula: Number(aula), video })) }); router.refresh(); onSalvo(r.aulas); } catch (e) { setErro(e.message); setBusy(false); } };
  const lista = modulos.map(m => ({ ...m, aulas: m.aulas.filter(a => comVideo || !a.video) })).filter(m => m.aulas.length);
  return (
    <Modal title="Vincular aulas e vídeos" onClose={onClose} busy={busy} wide className="mb-modal">
      <div className="rm-form mb-form">
        <div className="mb-vfiltros"><label>Curso<select value={cursoId} disabled={busy} onChange={e => setCursoId(Number(e.target.value))}>{cursos.map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}</select></label>
          <label className="mb-vcheck"><input type="checkbox" checked={comVideo} disabled={busy} onChange={e => { setComVideo(e.target.checked); if (!e.target.checked) setPares(p => Object.fromEntries(Object.entries(p).filter(([a]) => !aulas.find(x => x.id === Number(a))?.video))); }} /> Mostrar também as aulas que já têm vídeo</label></div>
        <p className="ct-hint">{Object.keys(sugeridos).length ? `${Object.keys(sugeridos).length === 1 ? '1 par foi sugerido' : `${Object.keys(sugeridos).length} pares foram sugeridos`} pelo nome do arquivo. Confira antes de salvar.` : 'Nenhum nome de arquivo combinou com as aulas. Escolha o vídeo de cada uma.'}</p>
        {!lista.length && <p className="mb-vazio">{aulas.length ? 'Todas as aulas deste curso já têm vídeo.' : 'Este curso ainda não tem aulas. Crie as aulas primeiro.'}</p>}
        {lista.map(m => <section key={m.id} className="mb-vatr"><h4>{m.titulo} <small>{m.categoria}</small></h4>
          {m.aulas.map(a => <label key={a.id}><span>{a.titulo}{a.video && <small>Hoje: {usado(a.id) || 'vídeo do YouTube'}. Trocar mantém o progresso dos alunos se a duração for praticamente a mesma.</small>}{pares[a.id] && vezes(pares[a.id]) > 1 && <small className="rm-cheio">Este vídeo está em mais de uma aula.</small>}</span>
            <select value={pares[a.id] || ''} disabled={busy} className={pares[a.id] ? 'on' : ''} onChange={e => setPares(p => ({ ...p, [a.id]: Number(e.target.value) || undefined }))}><option value="">{a.video ? 'Manter como está' : 'Escolha o vídeo'}</option><Opcoes curso={curso} videos={prontos} /></select></label>)}</section>)}
      </div>
      {erro && <p className="warn" role="alert">{erro}</p>}
      <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button type="button" className="primary" disabled={busy || !escolhidos.length} onClick={salvar}>{busy ? 'Salvando…' : escolhidos.length ? `Vincular ${escolhidos.length} ${escolhidos.length === 1 ? 'vídeo' : 'vídeos'}` : 'Vincular'}</button></div>
    </Modal>
  );
}
