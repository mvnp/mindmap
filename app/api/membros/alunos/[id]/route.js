import { route } from '@/lib/roadmap';
import { editAluno, removeAluno } from '@/lib/membros-alunos';
export const dynamic = 'force-dynamic';

// PATCH: { area?, cursos } · DELETE ?area=: tira da Academy; a conta continua
export const PATCH = route(async ({ user, params, body }) => editAluno(user, params.id, await body()), { professor: true });
export const DELETE = route(({ req, user, params }) => removeAluno(user, params.id, new URL(req.url).searchParams.get('area')), { professor: true });
