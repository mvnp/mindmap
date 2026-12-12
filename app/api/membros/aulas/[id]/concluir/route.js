import { route } from '@/lib/roadmap';
import { concluir } from '@/lib/membros-progresso';
export const dynamic = 'force-dynamic';

// { concluida: true | false }
export const POST = route(async ({ user, params, body }) => concluir(user, params.id, !!(await body()).concluida));
