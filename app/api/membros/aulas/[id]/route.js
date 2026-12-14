import { route } from '@/lib/roadmap';
import { getAula } from '@/lib/membros';
import { completarFormatos } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => { const aula = getAula(user, params.id); completarFormatos(); return aula; });
