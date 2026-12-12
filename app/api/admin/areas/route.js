import { route } from '@/lib/roadmap';
import { addArea, listAreas } from '@/lib/membros-areas-admin';
export const dynamic = 'force-dynamic';

// áreas de membros e os usuários vinculados (somente master). POST: { nome, slug?, ativo?, vincular: [ids] }
export const GET = route(() => listAreas(), { master: true });
export const POST = route(async ({ body }) => addArea(await body()), { master: true });
