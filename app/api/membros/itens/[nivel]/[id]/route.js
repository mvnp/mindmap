import { route } from '@/lib/roadmap';
import { deleteItem, getItem, updateItem } from '@/lib/membros';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = route(({ params }) => getItem(params.nivel, params.id), { master: true });
// só os campos enviados mudam · remover: ids de anexos · tirar: ['capa', 'headline']
export const PATCH = route(async ({ req, params }) => {
  const { dados, files } = await cardForm(req, ['capa', 'headline', 'arquivos']);
  return updateItem(params.nivel, params.id, dados, files);
}, { master: true });
export const DELETE = route(({ params }) => deleteItem(params.nivel, params.id), { master: true });
