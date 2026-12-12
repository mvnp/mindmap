import { route } from '@/lib/roadmap';
import { regras } from '@/lib/membros-produtos';
import { IMAGENS } from '@/lib/membros-core';
import { cardForm } from '@/lib/kanban-form';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = route(({ params }) => regras(params.nivel).ler(params.id), { master: true });
// só os campos enviados mudam · remover: ids de anexos · tirar: ['capa', 'headline', …] · reusar: { headline: id da imagem de outro item }
export const PATCH = route(async ({ req, params }) => {
  const { dados, files } = await cardForm(req, ['capa', ...Object.keys(IMAGENS), 'arquivos']);
  return regras(params.nivel).mudar(params.id, dados, files);
}, { master: true });
export const DELETE = route(({ params }) => regras(params.nivel).excluir(params.id), { master: true });
