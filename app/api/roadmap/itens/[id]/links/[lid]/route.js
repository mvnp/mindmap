import { route, deleteLink } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

export const DELETE = route(({ user, params }) => deleteLink(user.id, params.id, params.lid));
