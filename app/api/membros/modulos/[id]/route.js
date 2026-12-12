import { route } from '@/lib/roadmap';
import { getModulo } from '@/lib/membros';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => getModulo(user, params.id));
