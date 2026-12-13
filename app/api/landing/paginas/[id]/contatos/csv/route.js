import { withAuth, fail } from '@/lib/auth';
import { exportCsv } from '@/lib/landing-contatos';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (_req, { params }, user) => {
  try {
    const { nome, csv } = exportCsv(user.id, (await params).id);
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'private, no-store' } });
  } catch (e) { return fail(e); }
});
