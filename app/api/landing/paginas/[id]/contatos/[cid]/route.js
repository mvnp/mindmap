import { route } from '@/lib/roadmap';
import { deleteContact } from '@/lib/landing-contatos';
export const dynamic = 'force-dynamic';

export const DELETE = route(({ user, params }) => deleteContact(user.id, params.id, params.cid));
