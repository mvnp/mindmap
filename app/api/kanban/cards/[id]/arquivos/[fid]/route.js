import { getFile } from '@/lib/kanban';
import { serveFile } from '@/lib/serve-file';
import { withAuth, fail } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (req, { params }, user) => {
  try { const { id, fid } = await params; return serveFile(req, getFile(user.id, id, fid)); } catch (e) { return fail(e); }
});
