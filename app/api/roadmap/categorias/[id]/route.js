import { route, updateCategory, deleteCategory } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const PATCH = route(async ({ user, params, body }) => updateCategory(user.id, params.id, await body()));
// os projetos e roadmaps da categoria continuam, sem categoria
export const DELETE = route(({ user, params }) => deleteCategory(user.id, params.id));
