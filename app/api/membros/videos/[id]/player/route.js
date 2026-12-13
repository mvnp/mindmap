import { route } from '@/lib/roadmap';
import { playerDoVideo } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// { url } assinada, para quem administra conferir o vídeo
export const GET = route(({ user, params }) => playerDoVideo(user, params.id), { professor: true });
