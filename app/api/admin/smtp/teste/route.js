import { route } from '@/lib/roadmap';
import { testar } from '@/lib/smtp';
export const dynamic = 'force-dynamic';

export const POST = route(async ({ user, body }) => testar(user, await body(), true), { master: true });
