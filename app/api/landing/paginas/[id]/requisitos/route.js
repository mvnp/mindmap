import { route } from '@/lib/roadmap';
import { saveRequirements } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const PUT = route(async ({ user, params, body }) => saveRequirements(user.id, params.id, await body()));
