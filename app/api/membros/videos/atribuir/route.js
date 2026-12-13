import { route } from '@/lib/roadmap';
import { atribuir } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// { area, pares: [{ aula, video }] }
export const POST = route(async ({ user, body }) => atribuir(user, await body()), { professor: true });
