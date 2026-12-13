import { AuthError, fail, withAuth } from '@/lib/auth';
import { stamp } from '@/lib/db-transfer';
import { MAX_ARQUIVO, SEGURANCA, exportar, importar, resumo } from '@/lib/funcionalidades';
export const dynamic = 'force-dynamic';

// GET: quantas há em cada ferramenta · ?arquivo=1: baixa todas num JSON, menos as de segurança · ?arquivo=seguranca: só as de segurança
export const GET = withAuth(async req => {
  try {
    const q = new URL(req.url).searchParams, seg = q.get('arquivo') === SEGURANCA;
    if (!q.has('arquivo')) return Response.json(resumo());
    return new Response(exportar(seg), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="funcionalidades-${seg ? `${SEGURANCA}-` : ''}${stamp()}.json"`, 'Cache-Control': 'no-store' } });
  } catch (e) { return fail(e); }
}, { master: true });

// POST (corpo = o arquivo): inclui e atualiza · ?previa=1: só conta o que mudaria
export const POST = withAuth(async req => {
  try {
    const grande = () => new AuthError(413, 'Arquivo grande demais (máx. 5 MB).');
    if (Number(req.headers.get('content-length')) > MAX_ARQUIVO) throw grande();
    const bytes = Buffer.from(await req.arrayBuffer()); if (bytes.length > MAX_ARQUIVO) throw grande();
    return Response.json(importar(bytes.toString('utf8'), new URL(req.url).searchParams.has('previa')));
  } catch (e) { return fail(e); }
}, { master: true });
