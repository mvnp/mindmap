import { withAuth, clearCookie, fail, AuthError } from '@/lib/auth';
import { exportDatabase, importDatabase, stamp, MAX_IMPORT } from '@/lib/db-transfer';
export const dynamic = 'force-dynamic';

// GET: baixa uma cópia do banco inteiro (.db) — somente master
export const GET = withAuth(async () => {
  try {
    return new Response(exportDatabase(), {
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="mindmap-${stamp()}.db"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) { return fail(e); }
}, { master: true });

// POST (corpo = bytes do arquivo .db): SUBSTITUI todos os dados e encerra todas as sessões — somente master
export const POST = withAuth(async req => {
  try {
    if (Number(req.headers.get('content-length')) > MAX_IMPORT) throw new AuthError(413, 'Arquivo grande demais (máx. 100 MB).');
    const result = importDatabase(Buffer.from(await req.arrayBuffer()));
    return Response.json({ ok: true, ...result }, { headers: { 'Set-Cookie': clearCookie(req) } });
  } catch (e) { return fail(e); }
}, { master: true });
