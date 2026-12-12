// Exportar o roteiro em PDF: monta um documento só com o conteúdo e abre a impressão do navegador ("Salvar como PDF").
// O texto sai pesquisável, com quebras de página certas e sem biblioteca extra. Só roda no navegador.
import { clean, isEmptyHtml } from '@/lib/rich';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const CSS = `
@page { size: A4; margin: 18mm 17mm 20mm; @bottom-right { content: counter(page) " / " counter(pages); font: 9pt 'Segoe UI', Arial, sans-serif; color: #777; } }
* { box-sizing: border-box; }
body { margin: 0; font: 11.5pt/1.6 'Segoe UI', Arial, sans-serif; color: #1d1d1d; overflow-wrap: anywhere; }
h1 { font-size: 21pt; line-height: 1.2; margin: 0 0 4pt; }
.meta { color: #666; font-size: 9.5pt; margin: 0 0 14pt; padding-bottom: 9pt; border-bottom: 2px solid #d92d3a; }
h4 { font-size: 10pt; color: #b71f2c; margin: 16pt 0 4pt; }
h2, h3 { line-height: 1.3; margin: 13pt 0 3pt; } h2 { font-size: 14.5pt; } h3 { font-size: 12.5pt; }
h1, h2, h3, h4 { break-after: avoid; }
p { margin: 0 0 7pt; orphans: 3; widows: 3; } .pre { white-space: pre-wrap; }
em, i { color: #555; } ul, ol { margin: 0 0 8pt; padding-left: 20pt; } li { margin-bottom: 2pt; }
blockquote { margin: 0 0 8pt; padding-left: 10pt; border-left: 3px solid #e9a5aa; color: #444; }
a { color: #1f5fbf; } .url { color: #666; font-size: 9.5pt; }
figure { margin: 0 0 10pt; break-inside: avoid; } figure img { max-width: 100%; max-height: 110mm; display: block; } figcaption { font-size: 9pt; color: #666; }`;

// info: linhas curtas sobre o roteiro (projeto, categoria, data…) · fileUrl(arquivo) → endereço da imagem
export function roteiroHtml(item, info, fileUrl) {
  const sec = (t, html) => (html ? `<section><h4>${esc(t)}</h4>${html}</section>` : '');
  const links = tipo => item.links.filter(l => l.tipo === tipo).map(l => `<li><a href="${esc(l.url)}">${esc(l.titulo || l.url)}</a>${l.titulo ? ` <span class="url">${esc(l.url)}</span>` : ''}</li>`).join('');
  const imgs = item.arquivos.filter(f => f.tipo === 'imagem'), outros = item.arquivos.filter(f => f.tipo !== 'imagem');
  const ul = li => li && `<ul>${li}</ul>`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(item.titulo || 'Roteiro')}</title><style>${CSS}</style></head><body>
<h1>${esc(item.titulo || 'Sem título')}</h1><p class="meta">${info.filter(Boolean).map(esc).join(' · ')}</p>
${sec('Resumo', item.resumo && `<p class="pre">${esc(item.resumo)}</p>`)}
${sec('Roteiro', !isEmptyHtml(item.conteudo) && clean(item.conteudo))}
${sec('YouTube', ul(links('youtube')))}${sec('Links', ul(links('link')))}
${sec('Imagens', imgs.map(f => `<figure><img src="${esc(fileUrl(f))}" alt=""><figcaption>${esc(f.nome)}</figcaption></figure>`).join(''))}
${sec('Outros arquivos', ul(outros.map(f => `<li>${esc(f.nome)}</li>`).join('')))}
</body></html>`;
}

const nomeArquivo = t => (t || 'Roteiro').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Roteiro';

export async function exportPdf(item, info, fileUrl) {
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-same-origin allow-modals');   // sem scripts: o documento só é impresso
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
  const pronto = new Promise((ok, erro) => { f.onload = ok; f.onerror = () => erro(new Error('não foi possível montar o documento')); });
  f.srcdoc = roteiroHtml(item, info, fileUrl);
  document.body.append(f);
  const titulo = document.title;
  let feito = false;
  const fim = () => { if (feito) return; feito = true; document.title = titulo; f.remove(); };
  try {
    await pronto;   // o load do documento já espera as imagens
    document.title = nomeArquivo(item.titulo);   // nome sugerido para o arquivo
    f.contentWindow.addEventListener('afterprint', () => setTimeout(fim, 300));
    f.contentWindow.focus(); f.contentWindow.print();
    setTimeout(fim, 120000);   // navegador que não avisa o fim da impressão
  } catch (e) { fim(); throw e; }
}
