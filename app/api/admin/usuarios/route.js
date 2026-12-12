import { route } from '@/lib/roadmap';
import { listUsers, addUser } from '@/lib/usuarios';
export const dynamic = 'force-dynamic';

// usuários do sistema (somente master); campos em lib/usuarios.js
export const GET = route(() => listUsers(), { master: true });
export const POST = route(async ({ user, body }) => addUser(await body(), user), { master: true });
