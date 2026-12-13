import { route } from '@/lib/roadmap';
import { estado, executar } from '@/lib/membros-lote';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// o que a IA recebe junto de cada pedido: onde o usuário está e a estrutura da Academy
export const GET = route(({ req, user }) => ({ texto: estado(user, new URL(req.url).searchParams.get('rota') || '') }), { professor: true });
// uma ferramenta do assistente: { name, input, run, area, medidas: { link do vídeo: segundos } }
export const POST = route(async ({ user, body }) => { const b = await body(); return executar(user, String(b.name), b.input, b.run, b.medidas, b.area); }, { professor: true });
