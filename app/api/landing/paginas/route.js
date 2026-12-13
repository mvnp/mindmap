import { route } from '@/lib/roadmap';
import { createPage } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, body }) => createPage(user.id, await body()));
