import { route } from '@/lib/roadmap';
import { deleteSection, updateSection } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const PATCH = route(async ({ user, params, body }) => updateSection(user.id, params.id, params.sid, await body()));
export const DELETE = route(({ user, params }) => deleteSection(user.id, params.id, params.sid));
