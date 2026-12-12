import { route } from '@/lib/roadmap';
import { suggest } from '@/lib/membros-sugestao';
import { aiRateLimit } from '@/lib/ai';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// proposta da IA para um campo dos modais (botão ✦)
export const POST = route(async ({ req, user, body }) => {
  aiRateLimit(user.id);
  return suggest(user.id, await body(), req.signal);
}, { master: true });
