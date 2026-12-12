import { route, createCategory } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, body }) => createCategory(user.id, await body()));
