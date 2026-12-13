import { route } from '@/lib/roadmap';
import { addSection, reorderSections } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, params, body }) => addSection(user.id, params.id, await body()));
// { ids } na ordem nova
export const PUT = route(async ({ user, params, body }) => reorderSections(user.id, params.id, (await body()).ids));
