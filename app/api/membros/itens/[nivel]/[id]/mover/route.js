import { route } from '@/lib/roadmap';
import { moveItem } from '@/lib/membros';
export const dynamic = 'force-dynamic';

// { d: -1 | 1 }
export const POST = route(async ({ params, body }) => moveItem(params.nivel, params.id, (await body()).d), { master: true });
