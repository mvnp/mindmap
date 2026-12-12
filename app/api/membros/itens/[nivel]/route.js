import { route } from '@/lib/roadmap';
import { createItem } from '@/lib/membros';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// item novo: { pai, titulo, … } + arquivos "capa", "headline" e "arquivos"
export const POST = route(async ({ req, params }) => {
  const { dados, files } = await cardForm(req, ['capa', 'headline', 'arquivos']);
  return createItem(params.nivel, dados, files);
}, { master: true });
