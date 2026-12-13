import { route } from '@/lib/roadmap';
import { addArea, listAreas } from '@/lib/membros-areas-admin';
import { formOuJson } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';

// áreas de membros e os usuários vinculados (somente master). POST: { nome, slug?, ativo?, vincular: [ids], titulo?, categoria?, resumo?, descricao? }, em JSON ou multipart ("dados" e a imagem "headline")
export const GET = route(() => listAreas(), { master: true });
export const POST = route(async ({ req }) => { const { dados, files } = await formOuJson(req, ['headline']); return addArea(dados, files); }, { master: true });
