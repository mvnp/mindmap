import { route } from '@/lib/roadmap';
import { concluido } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// o navegador terminou de enviar: começa a acompanhar a conversão
export const POST = route(({ user, params }) => concluido(user, params.id), { professor: true });
