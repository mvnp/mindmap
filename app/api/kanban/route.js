import { route } from '@/lib/roadmap';
import { listBoards } from '@/lib/kanban';
export const dynamic = 'force-dynamic';

// quadros do usuário e os compartilhados com ele
export const GET = route(({ user }) => listBoards(user.id));
