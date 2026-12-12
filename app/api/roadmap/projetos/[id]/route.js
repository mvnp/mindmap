import { route, updateProject, deleteProject } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const PATCH = route(async ({ user, params, body }) => updateProject(user.id, params.id, await body()));
export const DELETE = route(({ user, params }) => deleteProject(user.id, params.id));
