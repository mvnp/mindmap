import { route } from '@/lib/roadmap';
import { mudarArea } from '@/lib/membros-areas';
export const dynamic = 'force-dynamic';

// { nome?, slug? } · o resto (ativo, usuários, criar e excluir) é do master, em /api/admin/areas
export const PATCH = route(async ({ user, params, body }) => mudarArea(user, params.id, await body()), { professor: true });
