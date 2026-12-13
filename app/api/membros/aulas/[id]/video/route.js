import { route } from '@/lib/roadmap';
import { playerDaAula } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// { url } assinada e com prazo, só para quem pode abrir a aula
export const GET = route(({ user, params }) => playerDaAula(user, params.id));
