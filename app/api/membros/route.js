import { route } from '@/lib/roadmap';
import { arvore } from '@/lib/membros';
export const dynamic = 'force-dynamic';

// projetos → cursos → categorias → módulos → aulas que a pessoa enxerga
export const GET = route(({ user }) => arvore(user));
