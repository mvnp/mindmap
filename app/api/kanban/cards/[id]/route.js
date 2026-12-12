import { route } from '@/lib/roadmap';
import { getCard, updateCard, deleteCard } from '@/lib/kanban';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// card completo, com anexos e histórico
export const GET = route(({ user, params }) => getCard(user.id, params.id));
// só os campos enviados mudam · remover: ids de anexos
export const PATCH = route(async ({ req, user, params }) => {
  const { dados, files } = await cardForm(req);
  return updateCard(user, params.id, dados, files);
});
export const DELETE = route(({ user, params }) => deleteCard(user, params.id));
