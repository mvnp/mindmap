import { route } from '@/lib/roadmap';
import { editArea, removeArea } from '@/lib/membros-areas-admin';
export const dynamic = 'force-dynamic';

// PATCH: { nome?, slug?, ativo?, vincular?, desvincular? } · DELETE: apaga a área com tudo o que há dentro. Somente master
export const PATCH = route(async ({ params, body }) => editArea(params.id, await body()), { master: true });
export const DELETE = route(({ params }) => removeArea(params.id), { master: true });
