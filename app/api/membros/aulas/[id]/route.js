import { route } from '@/lib/roadmap';
import { getAula } from '@/lib/membros';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => getAula(user, params.id));
