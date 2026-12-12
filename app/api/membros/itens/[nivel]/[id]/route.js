import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
import { IMAGENS } from '@/lib/membros-core';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = route(({ user, params }) => regras(params.nivel, user).ler(params.id), { professor: true });
// só os campos enviados mudam · remover: ids de anexos · tirar: ['capa', 'headline', …] · reusar: { headline: id da imagem de outro item }
export const PATCH = route(async ({ req, user, params }) => {
  const { dados, files } = await cardForm(req, ['capa', ...Object.keys(IMAGENS), 'arquivos']);
  return regras(params.nivel, user).mudar(params.id, dados, files);
}, { professor: true });
export const DELETE = route(({ user, params }) => regras(params.nivel, user).excluir(params.id), { professor: true });
