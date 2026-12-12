import { route } from '@/lib/roadmap';
import { createCard } from '@/lib/kanban';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const POST = route(async ({ req, user, params }) => {
  const { dados, files } = await cardForm(req);
  return createCard(user, params.id, dados, files);
});
