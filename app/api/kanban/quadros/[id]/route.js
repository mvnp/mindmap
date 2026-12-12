import { route } from '@/lib/roadmap';
import { getBoard, updateBoard, deleteBoard } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

// ?desde=&ate= (instantes ISO, "ate" exclusivo): cards criados, editados ou movidos no período; sem eles, todos
export const GET = route(({ req, user, params }) => {
  const sp = new URL(req.url).searchParams;
  return getBoard(user.id, params.id, { desde: sp.get('desde'), ate: sp.get('ate') });
});
export const PATCH = route(async ({ user, params, body }) => updateBoard(user.id, params.id, await body()));
export const DELETE = route(({ user, params }) => deleteBoard(user.id, params.id));
