import { route } from '@/lib/roadmap';
import { resumo, addSaldo } from '@/lib/saldo';
export const dynamic = 'force-dynamic';

// saldo de IA (somente master): quanto resta de Claude e Codex; campos em lib/saldo.js
export const GET = route(() => resumo(), { master: true });
export const POST = route(async ({ user, body }) => addSaldo(user, await body()), { master: true });
