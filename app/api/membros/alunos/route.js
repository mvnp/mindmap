import { route } from '@/lib/roadmap';
import { baseUrl } from '@/lib/auth';
import { addAluno, listAlunos } from '@/lib/membros-alunos';
export const dynamic = 'force-dynamic';

// alunos de uma Academy. area: vazio = a primeira da pessoa
export const GET = route(({ req, user }) => listAlunos(user, new URL(req.url).searchParams.get('area')), { professor: true });
// { area?, email, nome, sobrenome, telefone?, whatsapp?, aniversario?, senha?, ativo?, cursos: [{ id, ate }], produto? }
export const POST = route(async ({ req, user, body }) => addAluno(user, await body(), baseUrl(req)), { professor: true });
