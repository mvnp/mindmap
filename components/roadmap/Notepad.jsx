'use client';
// Bloco de notas do roteiro: edição (texto rico) e visualização, com anexos e links. O texto é salvo sozinho por RoadmapApp.
import { useEffect, useRef, useState } from 'react';
import { clean, isEmptyHtml, fmtSize, TIPO_ICON } from '@/lib/rich';
import { RICH_TOOLS, richExec, pastePlain, FileSections } from '../ContentModal';
import ImageViewer, { openHere } from '../ImageViewer';
import { VoiceField, MicButton, useDictation } from '../Voice';
import AiField from './AiField';
import { Specs } from './Modals';

const TOOLS = [
  ['undo', 'Desfazer (Ctrl+Z)', '↶'], ['redo', 'Refazer (Ctrl+Y)', '↷'], ['h2', 'Título', <b key="h2">T</b>],
  ...RICH_TOOLS.slice(0, -1), ['quote', 'Citação', '❝'], RICH_TOOLS.at(-1),
];
const words = html => { const t = String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim(); return t ? t.split(/\s+/).length : 0; };
// cerca de 150 palavras faladas por minuto
const tempo = n => { const s = Math.round(n / 150 * 60); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`; };

function RichText({ html, rev, onChange, locked }) {
  const ed = useRef(null), d = useDictation();
  const [heard, setHeard] = useState('');
  const { cancel } = d;
  const htmlRef = useRef(html); useEffect(() => { htmlRef.current = html; });
  // enquanto se digita, quem manda é o DOM do editor; ele só é refeito quando o texto vem de fora (rev: outro roadmap, IA, desfazer)
  useEffect(() => { if (ed.current) ed.current.innerHTML = clean(htmlRef.current); }, [rev]);
  useEffect(() => { if (locked) cancel(); }, [locked, cancel]);

  const talk = () => {
    if (d.on) return d.stop();
    const el = ed.current, sel = getSelection();
    if (!el.contains(sel.anchorNode)) {   // sem cursor no texto: dita no fim
      el.focus();
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
    }
    let done = 0; setHeard('');
    d.start((fin, part) => {   // só o que já está confirmado entra no texto; o parcial aparece na barra
      setHeard(part);
      const novo = fin.slice(done).trim(); if (!novo) return;
      done = fin.length; el.focus();
      const s = getSelection(), prev = s.anchorNode?.nodeType === 3 ? s.anchorNode.data.slice(0, s.anchorOffset) : '';
      const t = !prev.trim() || /[.!?]\s*$/.test(prev) ? novo[0].toUpperCase() + novo.slice(1) : novo;
      document.execCommand('insertText', false, `${prev && !/\s$/.test(prev) ? ' ' : ''}${t}`);
    });
  };
  const onInput = e => {
    const el = e.currentTarget;
    if (isEmptyHtml(el.innerHTML)) { if (!el.querySelector('li, h2, h3, blockquote')) el.innerHTML = ''; onChange(''); }   // apagou tudo: volta o texto de exemplo
    else onChange(el.innerHTML);
  };
  return (
    <div className="rm-rich">
      <div className="ct-tools">
        {TOOLS.map(([cmd, tt, ic]) => <button key={cmd} type="button" title={tt} aria-label={tt} disabled={locked} onMouseDown={e => e.preventDefault()} onClick={() => richExec(ed.current, cmd)}>{ic}</button>)}
        <MicButton d={d} onClick={talk} disabled={locked} label="Ditar no roteiro" />
        {d.on && <span className="rm-heard">{heard || 'Ouvindo…'}</span>}
        {d.err && <span className="rm-heard bad">{d.err}</span>}
      </div>
      <div ref={ed} className="ct-rich" contentEditable={!locked} suppressContentEditableWarning spellCheck role="textbox" aria-multiline="true" aria-label="Roteiro"
        data-ph="Escreva ou dite o roteiro aqui, ou peça para a IA gerar…" onInput={onInput} onPaste={pastePlain} />
    </div>
  );
}

// texto formatado só para leitura. A higienização precisa do navegador (no servidor clean() devolve vazio), então entra depois de montar
function Texto({ html }) {
  const [limpo, setLimpo] = useState('');
  useEffect(() => setLimpo(clean(html)), [html]);
  return <div className="ct-text" dangerouslySetInnerHTML={{ __html: limpo }} />;
}

// onItem recebe o roadmap devolvido pelo servidor depois de mexer em arquivos e links
export default function Notepad({ ai, item, rev, modo, locked, edit, call, onItem }) {
  const [url, setUrl] = useState(''), [tit, setTit] = useState(''), [yt, setYt] = useState('');
  const [busy, setBusy] = useState(''), [err, setErr] = useState({}), [img, setImg] = useState(null);   // img: id da imagem aberta no meio da tela
  const fileIn = useRef(null);
  const base = `/api/roadmap/itens/${item.id}`, n = words(item.conteudo), off = locked || !!busy;
  const fileUrl = (f, q = '') => `${base}/arquivos/${f.id}${q}`;
  const links = item.links.filter(l => l.tipo === 'link'), videos = item.links.filter(l => l.tipo === 'youtube');

  const run = async (k, fn) => {
    setBusy(k); setErr({});
    try { onItem(await fn()); return true; } catch (e) { setErr({ [k]: e.message }); return false; } finally { setBusy(''); }
  };
  const upload = files => {
    if (!files.length || off) return;
    const big = files.find(f => f.size > 25 * 1024 * 1024); if (big) return setErr({ arq: `“${big.name}” passa de 25 MB.` });
    run('arq', () => { const fd = new FormData(); files.forEach(f => fd.append('arquivos', f, f.name)); return call(`${base}/arquivos`, 'POST', fd); });
  };
  const addLink = async e => { e.preventDefault(); if (await run('link', () => call(`${base}/links`, 'POST', { url, titulo: tit }))) { setUrl(''); setTit(''); } };
  const addYt = async e => { e.preventDefault(); if (await run('yt', () => call(`${base}/links`, 'POST', { url: yt, tipo: 'youtube' }))) setYt(''); };
  const delLink = (k, l) => run(k, () => call(`${base}/links/${l.id}`, 'DELETE'));

  if (modo === 'ver') {
    const vazio = !item.resumo && isEmptyHtml(item.conteudo) && !item.arquivos.length && !item.links.length;
    return (
      <article className="rm-note ct-view"><div className="ct-body">
        {vazio && <p className="ct-hint">Este roadmap ainda está vazio. Volte para a edição ou peça um roteiro à IA.</p>}
        {item.resumo && <section><h4>Resumo</h4><p className="ct-desc">{item.resumo}</p></section>}
        {!isEmptyHtml(item.conteudo) && <section><h4>Roteiro <small>{n} palavras · cerca de {tempo(n)} de fala</small></h4><Texto html={item.conteudo} /></section>}
        {videos.length > 0 && <section><h4>YouTube</h4><div className="rm-yts">{videos.map(v => <iframe key={v.id} src={`https://www.youtube-nocookie.com/embed/${v.video_id}`} title={v.titulo || 'Vídeo do YouTube'} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />)}</div></section>}
        {links.length > 0 && <section><h4>Links</h4><ul className="rm-links">{links.map(l => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.titulo || l.url}</a></li>)}</ul></section>}
        <FileSections files={item.arquivos} urlOf={fileUrl} />
      </div></article>
    );
  }
  return (
    <article className="rm-note rm-form" onDragOver={e => e.preventDefault()} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); upload([...e.dataTransfer.files]); } }}>
      <label>Resumo<AiField ai={ai} campo="item.resumo" multiline rows={3} maxLength={4000} value={item.resumo} disabled={locked} onChange={v => edit({ resumo: v })} placeholder="Do que trata, para quem e o que se espera" /></label>
      <div className="rm-lbl">
        <span>Roteiro <small>{n} palavras · cerca de {tempo(n)} de fala</small></span>
        <RichText html={item.conteudo} rev={rev} locked={locked} onChange={h => edit({ conteudo: h })} />
      </div>

      <div className="rm-lbl">
        <span>Arquivos <small>imagens, textos e PDFs · até 25 MB cada · {item.arquivos.length}/20 · arraste para cá</small></span>
        <div className="ct-files">
          {item.arquivos.map(f => (
            <span key={f.id} className="ct-chip" title={f.nome}>{TIPO_ICON[f.tipo]} <a href={fileUrl(f)} target="_blank" rel="noopener noreferrer" onClick={f.tipo === 'imagem' ? openHere(() => setImg(f.id)) : undefined}><em>{f.nome}</em></a><small>{fmtSize(f.tamanho)}</small>
              <button type="button" title="Remover arquivo" disabled={off} onClick={() => run('arq', () => call(fileUrl(f), 'DELETE'))}>×</button></span>
          ))}
          <button type="button" className="ct-add" disabled={off} onClick={() => fileIn.current.click()}>{busy === 'arq' ? 'Aguarde…' : '＋ Adicionar arquivos'}</button>
          <input ref={fileIn} type="file" multiple hidden onChange={e => { upload([...e.target.files]); e.target.value = ''; }} />
        </div>
        {img && <ImageViewer files={item.arquivos.filter(f => f.tipo === 'imagem')} id={img} urlOf={fileUrl} onSelect={setImg} onClose={() => setImg(null)} />}
        {err.arq && <em className="vf-err">{err.arq}</em>}
      </div>

      <div className="rm-cols">
        <form className="rm-lbl" onSubmit={addLink}>Hiperlink
          <VoiceField value={url} maxLength={2000} disabled={locked} onChange={setUrl} placeholder="https://…" aria-label="Endereço do link" />
          <div className="rm-add"><VoiceField value={tit} maxLength={200} disabled={locked} onChange={setTit} placeholder="Nome do link (opcional)" aria-label="Nome do link" /><button disabled={off || !url.trim()}>Adicionar</button></div>
          {err.link && <em className="vf-err">{err.link}</em>}
          <ul className="rm-links">{links.map(l => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url}>{l.titulo || l.url}</a><button type="button" title="Remover link" disabled={off} onClick={() => delLink('link', l)}>×</button></li>)}</ul>
        </form>
        <form className="rm-lbl" onSubmit={addYt}>YouTube
          <div className="rm-add"><VoiceField value={yt} maxLength={2000} disabled={locked} onChange={setYt} placeholder="Link do vídeo ou Short" aria-label="Link do YouTube" /><button disabled={off || !yt.trim()}>Adicionar</button></div>
          {err.yt && <em className="vf-err">{err.yt}</em>}
          <div className="rm-thumbs">{videos.map(v => <span key={v.id}><a href={v.url} target="_blank" rel="noopener noreferrer"><img src={`https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`} alt={v.titulo || 'Vídeo do YouTube'} loading="lazy" /></a><button type="button" title="Remover vídeo" disabled={off} onClick={() => delLink('yt', v)}>×</button></span>)}</div>
        </form>
      </div>
      <details className="rm-specs"><summary>Especificações <small>o que a IA usa para escrever</small></summary><div><Specs ai={ai} f={item} set={k => v => edit({ [k]: v })} disabled={locked} /></div></details>
    </article>
  );
}
