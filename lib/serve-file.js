import fs from 'node:fs';
import { Readable } from 'node:stream';
import { absPath } from './conteudo.js';

// serve um arquivo anexado (f = linha da tabela: caminho, nome, mime, tipo) com suporte a Range (áudio/PDF) e cabeçalhos que
// impedem execução. Quem chama já conferiu a permissão. ?dl=1 baixa · ?view=1 abre HTML sem scripts
export function serveFile(req, f) {
  let size;
  try { if (f) size = fs.statSync(absPath(f.caminho)).size; } catch {}
  if (!f || size == null) return Response.json({ error: 'arquivo não encontrado' }, { status: 404 });

  const sp = new URL(req.url).searchParams;
  const dl = sp.get('dl') === '1' || f.tipo === 'planilha' || f.tipo === 'documento';   // planilha e documento: só para baixar
  const page = !dl && sp.get('view') === '1' && /\.html?$/i.test(f.nome);   // HTML aberto em nova aba: renderizado, mas sem scripts
  const headers = {
    'Content-Type': page ? 'text/html; charset=utf-8' : f.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff', 
    'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.nome)}`,
  };
  // HTML: origem isolada (sandbox sem allow-scripts) → nenhum script roda e nada acessa a sessão; só estilos e imagens embutidas
  if (page) headers['Content-Security-Policy'] = "sandbox; default-src 'none'; img-src data: https:; font-src data: https:; style-src 'unsafe-inline' https:";
  else if (f.tipo !== 'pdf') headers['Content-Security-Policy'] = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'";   // PDF precisa do visualizador do navegador
  let start = 0, end = size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(Number(m[2]), size - 1); }
    else { start = Math.max(0, size - Number(m[2])); }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  return new Response(Readable.toWeb(fs.createReadStream(absPath(f.caminho), { start, end })), { status, headers });
}
