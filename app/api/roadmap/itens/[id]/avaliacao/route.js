import { route, saveEvaluation } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// { notas: [{ diretiva_id, nota, justificativa, sugestao }] }
export const PUT = route(async ({ user, params, body }) => saveEvaluation(user.id, params.id, await body()));
