import { route, getItem, updateItem, deleteItem } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => getItem(user.id, params.id));
// só os campos enviados mudam
export const PATCH = route(async ({ user, params, body }) => updateItem(user.id, params.id, await body()));
export const DELETE = route(({ user, params }) => deleteItem(user.id, params.id));
