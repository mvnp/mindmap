import { route } from '@/lib/roadmap';
import { listVideos, novoVideo } from '@/lib/membros-videos';
export const dynamic = 'force-dynamic';

// a biblioteca de uma Academy: ?area=
export const GET = route(({ req, user }) => listVideos(user, new URL(req.url).searchParams.get('area')), { professor: true });
// cadastra o vídeo e devolve a assinatura para o navegador enviar o arquivo direto à Bunny
export const POST = route(async ({ user, body }) => novoVideo(user, await body()), { professor: true });
