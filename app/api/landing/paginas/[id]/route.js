import { route } from '@/lib/roadmap';
import { deletePage, getPage, updatePage } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => getPage(user.id, params.id));
// só os campos enviados mudam
export const PATCH = route(async ({ user, params, body }) => updatePage(user.id, params.id, await body()));
export const DELETE = route(({ user, params }) => deletePage(user.id, params.id));
