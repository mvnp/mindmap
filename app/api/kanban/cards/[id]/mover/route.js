import { route } from '@/lib/roadmap';
import { moveCard } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

// { status, antesDe?: id do card que fica logo abaixo } · sem antesDe vai para o fim da etapa
export const POST = route(async ({ user, params, body }) => moveCard(user, params.id, await body()));
