'use client';
// Refinar: um lápis para cada texto da prévia, no fim do bloco em que ele está, que abre o editor num modal. Nada disso entra na página:
// os lápis ficam numa camada própria (shadow DOM) sobre o documento da prévia, e o servidor marca cada texto com <!--lp:seção:posição-->.
import { useEffect, useState } from 'react';
import { briefingTexto } from '@/lib/landing-core';
import AiField from '../roadmap/AiField';
import { Modal } from '../roadmap/Modals';
import { iaDe } from './Modais';

const T = 24, VAO = 3;   // tamanho do lápis e espaço entre um e outro
const ESTILO = `button{position:absolute;width:${T}px;height:${T}px;padding:0;display:grid;place-items:center;border:2px solid #fff;border-radius:50%;background:#b45309;color:#fff;cursor:pointer;box-shadow:0 1px 5px #0007}button:hover,button:focus-visible{background:#7c2d12;outline:2px solid #fff;z-index:1}i{position:absolute;border:2px dashed #f59e0b;border-radius:4px;background:#f59e0b26;pointer-events:none}[hidden]{display:none}`;
const LAPIS = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/></svg>';
export const semQuebras = t => t.replace(/[ \t\n\r\f]+/g, ' ').replace(/^ | $/g, '');

// desenha os lápis no documento da prévia e devolve { posicionar, limpar }
function camada(doc, abrir) {
  const win = doc.defaultView, grupos = new Map(), marcas = [], w = doc.createTreeWalker(doc.body, 128);
  while (w.nextNode()) {
    const m = /^lp:(\d+):(\d+)$/.exec(w.currentNode.data), no = w.currentNode.nextSibling;
    if (m && no?.nodeType === 3 && /[\p{L}\p{N}]/u.test(no.data)) marcas.push({ secao: Number(m[1]), n: Number(m[2]), no });   // seta, estrela e traço sozinhos ficam de fora
  }
  const casa = doc.createElement('div'); casa.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483646';
  const raiz = casa.attachShadow({ mode: 'open' }), estilo = doc.createElement('style'); estilo.textContent = ESTILO; raiz.append(estilo);
  const contorno = [];
  const area = no => { const r = doc.createRange(); r.selectNodeContents(no); return [...r.getClientRects()].filter(x => x.width > 1 && x.height > 1); };
  const apagar = () => contorno.splice(0).forEach(x => x.remove());
  const contornar = no => { apagar(); for (const r of area(no)) { const i = doc.createElement('i'); i.style.cssText = `left:${r.left + win.scrollX - 3}px;top:${r.top + win.scrollY - 1}px;width:${r.width + 2}px;height:${r.height - 2}px`; raiz.append(i); contorno.push(i); } };
  for (const x of marcas) {
    let bloco = x.no.parentElement; while (bloco.parentElement && /^(inline|contents)$/.test(win.getComputedStyle(bloco).display)) bloco = bloco.parentElement;
    if (!grupos.has(bloco)) {   // recortes: carrossel e afins escondem o que passa da borda
      const recortes = []; for (let e = bloco; e && e !== doc.body; e = e.parentElement) { const c = win.getComputedStyle(e); if (c.overflowX !== 'visible' || c.overflowY !== 'visible') recortes.push(e); }
      grupos.set(bloco, { bloco, recortes, itens: [] });
    }
    const cru = /^(pre|break-spaces)/.test(win.getComputedStyle(x.no.parentElement).whiteSpace), texto = cru ? x.no.data.trim() : semQuebras(x.no.data);
    const b = doc.createElement('button'); b.type = 'button'; b.innerHTML = LAPIS; b.title = `Editar: ${texto.slice(0, 60)}`; b.setAttribute('aria-label', `Editar texto: ${texto.slice(0, 60)}`);
    b.addEventListener('pointerenter', () => contornar(x.no)); b.addEventListener('pointerleave', apagar); b.addEventListener('focus', () => contornar(x.no)); b.addEventListener('blur', apagar);
    b.addEventListener('click', () => abrir({ secao: x.secao, n: x.n, cru, texto, bloco: semQuebras(bloco.textContent).slice(0, 3000) }));
    raiz.append(b); grupos.get(bloco).itens.push({ b, no: x.no });
  }
  doc.documentElement.append(casa);   // fora do <body>: não mexe em :last-child nem no espaçamento da página
  const posicionar = () => {
    const largura = doc.documentElement.clientWidth, postos = [], textos = [];
    for (const g of grupos.values()) if (g.bloco.checkVisibility?.({ visibilityProperty: true }) ?? true) for (const i of g.itens) for (const a of area(i.no)) textos.push({ g, a });
    for (const g of grupos.values()) {
      const visivel = g.bloco.checkVisibility?.({ visibilityProperty: true }) ?? true, vistos = visivel ? g.itens.filter(i => area(i.no).length) : [];
      const fim = vistos.length ? area(vistos.at(-1).no).at(-1) : null, cx = fim && fim.right - 2, cy = fim && (fim.top + fim.bottom) / 2;
      const fora = !fim || g.recortes.some(e => { const r = e.getBoundingClientRect(); return cx < r.left || cx > r.right || cy < r.top || cy > r.bottom; });
      for (const i of g.itens) i.b.hidden = fora || !vistos.includes(i);
      if (fora) continue;
      const total = vistos.length * (T + VAO), x = Math.max(2, Math.min(fim.right + 5, largura - total - 2)); let y = cy - T / 2;
      // itens colados (menu): sobe para o canto, em vez de cobrir o começo do texto ao lado
      if (textos.some(({ g: o, a }) => o !== g && x < a.right && x + total > a.left && y < a.bottom && y + T > a.top)) y = Math.max(fim.top - T + 4, -win.scrollY);
      // e desce até não cobrir o lápis do vizinho
      for (let k = 0; k < 8 && postos.some(p => x < p.x + p.w && x + total > p.x && Math.abs(y - p.y) < T); k++) y += T + 1;
      postos.push({ x, y, w: total });
      vistos.forEach((i, k) => { const l = `${Math.round(x + k * (T + VAO) + win.scrollX)}px`, t = `${Math.round(y + win.scrollY)}px`; if (i.b.style.left !== l) i.b.style.left = l; if (i.b.style.top !== t) i.b.style.top = t; });
    }
  };
  doc.addEventListener('scroll', posicionar, { capture: true, passive: true }); win.addEventListener('resize', posicionar); posicionar();
  return { posicionar, limpar: () => { doc.removeEventListener('scroll', posicionar, { capture: true }); win.removeEventListener('resize', posicionar); casa.remove(); } };
}

// palco: ref do elemento que contém o iframe · pagina · salvar(edição, texto novo) grava e atualiza a prévia
export default function Refinar({ palco, pagina, salvar }) {
  const [ed, setEd] = useState(null);   // o texto aberto no editor
  useEffect(() => {
    let doc = null, c = null;
    // a prévia recarrega a cada mudança: quando o documento troca, os lápis são refeitos. As posições acompanham o que abre, anima ou muda de tamanho
    const bater = () => {
      const d = palco.current?.querySelector('iframe')?.contentDocument;
      if (!d?.body || d.readyState === 'loading' || d.URL === 'about:blank') return;
      if (d !== doc) { doc = d; c = camada(d, setEd); } else c.posicionar();
    };
    bater(); const t = setInterval(bater, 250);
    return () => { clearInterval(t); try { c?.limpar(); } catch {} };
  }, [palco]);
  return ed && <Editor key={`${ed.secao}:${ed.n}`} ed={ed} pagina={pagina} salvar={salvar} onClose={() => setEd(null)} />;
}

function Editor({ ed, pagina, salvar, onClose }) {
  const [t, setT] = useState(ed.texto), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const s = pagina.secoes.find(x => x.id === ed.secao), ai = iaDe({ 'Título da página': pagina.titulo, 'Informações extras': pagina.resumo, Briefing: briefingTexto(pagina.briefing), 'Seção': s?.nome, 'Bloco em que o texto aparece': ed.bloco });
  const gravar = async () => { if (busy) return; if (t.trim() === ed.texto) return onClose(); setBusy(true); setErr(''); try { await salvar(ed, t.trim()); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  const tecla = e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.target.tagName === 'TEXTAREA') { e.preventDefault(); gravar(); } };
  return (
    <Modal title="Editar texto" onClose={onClose} busy={busy}>
      <form className="rm-form" onKeyDown={tecla} onSubmit={e => { e.preventDefault(); gravar(); }}>
        <label>{s?.nome || 'Texto'}<AiField ai={ai} campo="pagina.texto" autoFocus multiline rows={Math.min(10, Math.max(3, Math.ceil(ed.texto.length / 50)))} maxLength={5000} value={t} onChange={setT} disabled={busy} />
          <small>{t.trim() ? 'Enter salva. Shift + Enter quebra a linha.' : 'Em branco, o texto sai da página.'}</small></label>
        <div className="modal-actions"><span className="msg bad" role="alert">{err}</span><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}
