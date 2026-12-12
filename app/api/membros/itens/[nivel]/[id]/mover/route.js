import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
export const dynamic = 'force-dynamic';

// { d: -1 | 1 }
export const POST = route(async ({ params, body }) => regras(params.nivel).mover(params.id, (await body()).d), { master: true });
