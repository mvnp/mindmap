import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
import { IMAGENS } from '@/lib/membros-core';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// item novo: { pai, titulo, … } + imagens (capa, headline, feed, story) e "arquivos". nivel também pode ser "produto", sem pai. area: só projeto e produto; vazio = a primeira da pessoa
export const POST = route(async ({ req, user, params }) => {
  const { dados, files } = await cardForm(req, ['capa', ...Object.keys(IMAGENS), 'arquivos']);
  return regras(params.nivel, user).criar(dados, files);
}, { professor: true });
