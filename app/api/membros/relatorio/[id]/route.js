import { route } from '@/lib/roadmap';
import { relatorio } from '@/lib/membros-progresso';
export const dynamic = 'force-dynamic';

// id = curso
export const GET = route(({ params }) => relatorio(params.id), { master: true });
