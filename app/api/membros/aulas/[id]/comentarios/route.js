import { route } from '@/lib/roadmap';
import { rateLimit } from '@/lib/auth';
import { comentar, listar } from '@/lib/membros-comentarios';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = route(({ user, params }) => listar(user, params.id));
// { texto, pai? } + arquivos
export const POST = route(async ({ req, user, params }) => {
  rateLimit(`mb-com:${user.id}`, 30, 600);
  const { dados, files } = await cardForm(req);
  return comentar(user, params.id, dados, files);
});
