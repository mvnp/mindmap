// Higieniza o texto formatado (HTML) do conteúdo dos blocos — sempre que for mostrado ou salvo. Só roda no navegador.
import DOMPurify from 'dompurify';

const CFG = { ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 's', 'strike', 'pre', 'code', 'a', 'div', 'span'], ALLOWED_ATTR: ['href'], ALLOW_DATA_ATTR: false };
let hooked = false;
export function clean(html) {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  if (!hooked) {
    hooked = true;
    DOMPurify.addHook('afterSanitizeAttributes', n => { if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer'); } });
  }
  return DOMPurify.sanitize(String(html ?? ''), CFG);
}
export const isEmptyHtml = html => !String(html || '').replace(/<[^>]*>|&nbsp;|\s/g, '');
// HTML do editor → texto com quebras, "- " e "1. ", para a IA ler. Só no navegador
export function htmlParaTexto(html) {
  const doc = new DOMParser().parseFromString(clean(html), 'text/html');
  const ler = n => {
    if (n.nodeType === 3) return n.data.replace(/\u00a0/g, ' ');
    const t = [...n.childNodes].map(ler).join('');
    if (n.tagName === 'BR') return '\n';
    if (n.tagName === 'LI') return `\n${n.parentNode.tagName === 'OL' ? `${[...n.parentNode.children].indexOf(n) + 1}.` : '-'} ${t.trim()}`;
    if (n.tagName === 'A') { const u = n.getAttribute('href'); return u && u !== t ? `${t} (${u})` : t; }
    return /^(P|DIV|H2|H3|UL|OL|BLOCKQUOTE|PRE)$/.test(n.tagName) ? `\n${t}\n` : t;
  };
  return ler(doc.body).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
// o caminho de volta: parágrafos, listas, linha curta terminada em ":" como subtítulo e endereços como links
export function textoParaHtml(texto) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/https?:\/\/(?:(?!&quot;|&[lg]t;)[^\s)])+/g, u => { const f = /[.,;:!?]*$/.exec(u)[0], l = u.slice(0, u.length - f.length); return `<a href="${l}">${l}</a>${f}`; });
  let html = '', lista = '';
  const abre = t => { if (t === lista) return; if (lista) html += `</${lista}>`; if (t) html += `<${t}>`; lista = t; };
  for (const l of String(texto).split('\n').map(x => x.trim()).filter(Boolean)) {
    const m = /^(?:([-•*])|\d+[.)])\s+(.+)/.exec(l);
    abre(m ? (m[1] ? 'ul' : 'ol') : '');
    html += m ? `<li>${esc(m[2])}</li>` : /^.{1,60}:$/.test(l) ? `<h3>${esc(l.slice(0, -1))}</h3>` : `<p>${esc(l)}</p>`;
  }
  abre('');
  return html;
}
export const fmtSize = b => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
export const TIPO_ICON = { texto: '📄', imagem: '🖼️', pdf: '📕', audio: '🎧', video: '🎬' };
