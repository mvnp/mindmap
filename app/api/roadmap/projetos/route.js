import { route, createProject } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, body }) => createProject(user.id, await body()));
