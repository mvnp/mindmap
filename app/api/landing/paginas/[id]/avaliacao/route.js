import { route } from '@/lib/roadmap';
import { saveEvaluation } from '@/lib/landing';
export const dynamic = 'force-dynamic';

// { notas: [{ requisito_id, nota, justificativa, sugestao }] }
export const PUT = route(async ({ user, params, body }) => saveEvaluation(user.id, params.id, await body()));
