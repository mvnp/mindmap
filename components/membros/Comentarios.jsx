'use client';
// Comentários da aula: comentário e resposta, com microfone e anexos de áudio, texto ou PDF.
import { useEffect, useRef, useState } from 'react';
import { MAX } from '@/lib/membros-core';
import { fmtSize } from '@/lib/rich';
import { call } from '../api';
import { VoiceField } from '../Voice';
import Icone from './Icone';
import { Anexos } from './Modulo';
import { iniciais, quando, useMembros } from './Shell';

const MAX_N = 5, MAX_ARQ = 25 * 1024 * 1024;

export default function Comentarios({ aulaId }) {
  const url = `/api/membros/aulas/${aulaId}/comentarios`;
  const [lista, setLista] = useState(null), [erro, setErro] = useState(''), [respondendo, setRespondendo] = useState(0), caixa = useRef(null);
  useEffect(() => { let off = false; call(url).then(l => !off && setLista(l), e => !off && setErro(e.message)); return () => { off = true; }; }, [url]);
  // veio do sino: rola até aqui depois que a lista existe
  useEffect(() => { if (lista && window.location.hash === '#comentarios') { caixa.current.scrollIntoView({ behavior: 'smooth' }); window.history.replaceState(null, '', window.location.pathname); } }, [lista]);

  const enviar = async (texto, arquivos, pai) => {
    const fd = new FormData(); fd.append('dados', JSON.stringify({ texto, pai })); arquivos.forEach(a => fd.append('arquivos', a, a.name));
    setLista(await call(url, 'POST', fd)); setRespondendo(0);
  };
  const excluir = async id => setLista(await call(`/api/membros/comentarios/${id}`, 'DELETE'));
  const total = (lista || []).reduce((n, c) => n + (c.removido ? 0 : 1) + c.respostas.filter(r => !r.removido).length, 0);
  return (
    <section className="mb-painel mb-com" id="comentarios" ref={caixa}>
      <h2>Comentários {total > 0 && <small>{total}</small>}</h2>
      <Escrever onEnviar={enviar} placeholder="Tire uma dúvida ou conte o que achou da aula" />
      {erro && <p className="mb-erro" role="alert">{erro}</p>}
      {lista && !lista.length && <p className="mb-vazio">Nenhum comentário ainda. Comece a conversa.</p>}
      <ul>{lista?.map(c => (
        <li key={c.id}>
          <Comentario c={c} onExcluir={excluir} onResponder={() => setRespondendo(respondendo === c.id ? 0 : c.id)} />
          {(c.respostas.length > 0 || respondendo === c.id) && <ul>
            {c.respostas.map(r => <li key={r.id}><Comentario c={r} onExcluir={excluir} /></li>)}
            {respondendo === c.id && <li><Escrever foco onEnviar={(t, a) => enviar(t, a, c.id)} onCancelar={() => setRespondendo(0)} placeholder={`Responder a ${c.nome}`} /></li>}
          </ul>}
        </li>
      ))}</ul>
    </section>
  );
}

function Comentario({ c, onResponder, onExcluir }) {
  const { user } = useMembros(), [certeza, setCerteza] = useState(false), [erro, setErro] = useState(''), [busy, setBusy] = useState(false);
  if (c.removido) return <p className="mb-vazio">Comentário removido.</p>;
  const apagar = async () => { setBusy(true); try { await onExcluir(c.id); } catch (e) { setErro(e.message); setBusy(false); } };
  return (
    <article>
      <span className="mb-avatar" aria-hidden>{iniciais(c.nome)}</span>
      <div>
        <header><b>{c.nome}</b>{c.equipe && <i>Equipe</i>}<small>{quando(c.created_at)}</small></header>
        {c.texto && <p className="mb-texto">{c.texto}</p>}
        {c.arquivos.length > 0 && <Anexos lista={c.arquivos} />}
        <footer>
          {onResponder && <button type="button" onClick={onResponder}>Responder</button>}
          {(c.meu || user.master) && !certeza && <button type="button" onClick={() => setCerteza(true)}>Excluir</button>}
          {certeza && <span>Excluir este comentário? <button type="button" className="ruim" disabled={busy} onClick={apagar}>Sim, excluir</button> <button type="button" disabled={busy} onClick={() => setCerteza(false)}>Não</button></span>}
          {erro && <em role="alert">{erro}</em>}
        </footer>
      </div>
    </article>
  );
}

function Escrever({ onEnviar, onCancelar, placeholder, foco }) {
  const [texto, setTexto] = useState(''), [arquivos, setArquivos] = useState([]), [busy, setBusy] = useState(false), [erro, setErro] = useState(''), entrada = useRef(null);
  const juntar = lista => {
    const erros = [], ok = [];
    for (const a of lista) {
      if (arquivos.length + ok.length >= MAX_N) { erros.push(`No máximo ${MAX_N} arquivos por comentário.`); break; }
      if (!a.size) erros.push(`“${a.name}” está vazio.`); else if (a.size > MAX_ARQ) erros.push(`“${a.name}” passa de 25 MB.`); else ok.push(a);
    }
    setArquivos(x => [...x, ...ok]); setErro(erros.join(' '));
  };
  const enviar = async e => {
    e.preventDefault(); setBusy(true); setErro('');
    try { await onEnviar(texto, arquivos); setTexto(''); setArquivos([]); } catch (x) { setErro(x.message); }
    setBusy(false);
  };
  return (
    <form className="mb-escrever" onSubmit={enviar}>
      <VoiceField multiline rows={foco ? 2 : 3} autoFocus={foco} maxLength={MAX.comentario} value={texto} onChange={setTexto} disabled={busy} placeholder={placeholder} aria-label={placeholder} />
      {arquivos.length > 0 && <div className="ct-files">{arquivos.map((a, i) => <span key={a.name + i} className="ct-chip new" title={a.name}><em>{a.name}</em><small>{fmtSize(a.size)}</small><button type="button" aria-label={`Tirar ${a.name}`} disabled={busy} onClick={() => setArquivos(x => x.filter((_, j) => j !== i))}>×</button></span>)}</div>}
      {erro && <p className="mb-erro" role="alert">{erro}</p>}
      <div>
        <button type="button" className="mb-btn fino" disabled={busy} title="Áudio, texto ou PDF, até 25 MB cada" onClick={() => entrada.current.click()}><Icone n="clipe" t={15} /> Anexar</button>
        <input ref={entrada} type="file" hidden multiple accept="audio/*,.txt,.md,.csv,.json,.html,.pdf" onChange={e => { juntar([...e.target.files]); e.target.value = ''; }} />
        <span />
        {onCancelar && <button type="button" className="mb-btn fino" disabled={busy} onClick={onCancelar}>Cancelar</button>}
        <button className="mb-btn cor" disabled={busy || (!texto.trim() && !arquivos.length)}>{busy ? 'Enviando…' : onCancelar ? 'Responder' : 'Comentar'}</button>
      </div>
    </form>
  );
}
