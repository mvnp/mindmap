import { route } from '@/lib/roadmap';
import { desfazer } from '@/lib/membros-lote';
export const dynamic = 'force-dynamic';

// volta o que a IA criou, mudou, moveu e clonou num pedido: { run }
export const POST = route(async ({ user, body }) => desfazer(user, (await body()).run), { professor: true });
