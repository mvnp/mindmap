import { route } from '@/lib/roadmap';
import { shareInfo, updateShare, removeShare } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

// só o dono: visibilidade, pessoas e convites pendentes
export const GET = route(({ user, params }) => shareInfo(user.id, params.id));
export const PATCH = route(async ({ user, params, body }) => updateShare(user.id, params.id, await body()));
export const DELETE = route(async ({ user, params, body }) => removeShare(user.id, params.id, await body()));
