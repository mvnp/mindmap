import { route } from '@/lib/roadmap';
import { listContacts, markRead } from '@/lib/landing-contatos';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => listContacts(user.id, params.id));
// marca todos como lidos
export const PUT = route(({ user, params }) => markRead(user.id, params.id));
