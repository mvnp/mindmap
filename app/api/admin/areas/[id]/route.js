import { route } from '@/lib/roadmap';
import { editArea, removeArea } from '@/lib/membros-areas-admin';
import { formOuJson } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';

// PATCH: { nome?, slug?, ativo?, vincular?, desvincular?, titulo?, categoria?, resumo?, descricao?, tirar?: ['headline'] }, em JSON ou multipart com a imagem "headline" · DELETE: apaga a Academy com tudo o que há dentro. Somente master
export const PATCH = route(async ({ req, params }) => { const { dados, files } = await formOuJson(req, ['headline']); return editArea(params.id, dados, files); }, { master: true });
export const DELETE = route(({ params }) => removeArea(params.id), { master: true });
