import { route } from '@/lib/roadmap';
import { limparMeu, salvarMeu, verMeu } from '@/lib/smtp';
export const dynamic = 'force-dynamic';

// SMTP próprio de quem está logado. A senha entra, mas nunca volta
export const GET = route(({ user }) => verMeu(user.id));
export const PUT = route(async ({ user, body }) => salvarMeu(user.id, await body()));
export const DELETE = route(({ user }) => limparMeu(user.id));
