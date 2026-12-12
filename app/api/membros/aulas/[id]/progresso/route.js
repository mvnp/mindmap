import { route } from '@/lib/roadmap';
import { registrar } from '@/lib/membros-progresso';
export const dynamic = 'force-dynamic';

// o player envia o trecho que acabou de tocar: { de, ate, posicao }
export const POST = route(async ({ user, params, body }) => registrar(user, params.id, await body()));
