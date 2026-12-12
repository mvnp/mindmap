import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
export const dynamic = 'force-dynamic';

// { d: -1 | 1 }
export const POST = route(async ({ user, params, body }) => regras(params.nivel, user).mover(params.id, (await body()).d), { professor: true });
