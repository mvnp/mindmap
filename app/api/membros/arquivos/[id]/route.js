import { getArquivo } from '@/lib/membros';
import { serveFile } from '@/lib/serve-file';
import { withAuth, fail } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (req, { params }, user) => {
  try { return serveFile(req, getArquivo(user, (await params).id)); } catch (e) { return fail(e); }
});
