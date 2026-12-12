import { projectRole } from '@/lib/db';
import { getFile } from '@/lib/conteudo';
import { serveFile } from '@/lib/serve-file';
import { withAuth } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// serve um arquivo anexado (só para quem tem acesso ao projeto)
export const GET = withAuth(async (req, { params }, user) => {
  const { id, nid, fid } = await params; const pid = Number(id);
  if (!projectRole(user.id, pid)) return Response.json({ error: 'não encontrado' }, { status: 404 });
  return serveFile(req, getFile(pid, decodeURIComponent(nid), fid));
});
