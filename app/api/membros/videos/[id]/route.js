import { route } from '@/lib/roadmap';
import { apagar, editar } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// { titulo?, curso? } · curso nulo = a pasta da Academy
export const PATCH = route(async ({ user, params, body }) => editar(user, params.id, await body()), { professor: true });
// ?emUso=1: pode tirar das aulas que o usam
export const DELETE = route(({ req, user, params }) => apagar(user, params.id, new URL(req.url).searchParams.has('emUso')), { professor: true });
