import { route } from '@/lib/roadmap';
import { excluir } from '@/lib/membros-comentarios';
export const dynamic = 'force-dynamic';

export const DELETE = route(({ user, params }) => excluir(user, params.id));
