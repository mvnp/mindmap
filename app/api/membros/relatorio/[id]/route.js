import { route } from '@/lib/roadmap';
import { relatorio } from '@/lib/membros-progresso';
export const dynamic = 'force-dynamic';

// id = curso
export const GET = route(({ user, params }) => relatorio(params.id, user), { professor: true });
