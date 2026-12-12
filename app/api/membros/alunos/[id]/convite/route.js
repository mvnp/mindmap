import { route } from '@/lib/roadmap';
import { baseUrl } from '@/lib/auth';
import { reenviar } from '@/lib/membros-alunos';
export const dynamic = 'force-dynamic';

// envia de novo o e-mail para a pessoa criar a senha: { area? }
export const POST = route(async ({ req, user, params, body }) => reenviar(user, params.id, (await body()).area, baseUrl(req)), { professor: true });
