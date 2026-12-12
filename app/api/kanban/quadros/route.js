import { route } from '@/lib/roadmap';
import { createBoard } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, body }) => createBoard(user.id, await body()));
