import { route } from '@/lib/roadmap';
import { unlinkCard } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

// desfaz o vínculo do card com o tópico ou roadmap; nenhum dos dois é excluído
export const DELETE = route(({ user, params }) => unlinkCard(user, params.id));
