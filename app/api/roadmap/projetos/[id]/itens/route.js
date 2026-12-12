import { route, createItem } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, params, body }) => createItem(user.id, params.id, await body()));
