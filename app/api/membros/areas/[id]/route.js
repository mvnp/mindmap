import { route } from '@/lib/roadmap';
import { mudarArea } from '@/lib/membros-areas-editar';
import { formOuJson } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';

// { nome?, slug?, titulo?, categoria?, resumo?, descricao?, tirar?: ['headline'] }, em JSON ou multipart com a imagem "headline" · o resto (ativo, usuários, criar e excluir) é do master, em /api/admin/areas
export const PATCH = route(async ({ req, user, params }) => { const { dados, files } = await formOuJson(req, ['headline']); return mudarArea(user, params.id, dados, files); }, { professor: true });
