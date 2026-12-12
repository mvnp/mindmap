import { route } from '@/lib/roadmap';
import { avisos, marcarVistos } from '@/lib/membros-comentarios';
export const dynamic = 'force-dynamic';

export const GET = route(({ user }) => avisos(user));
// { ate: id do aviso mais novo que a pessoa viu }
export const POST = route(async ({ user, body }) => marcarVistos(user, (await body()).ate));
