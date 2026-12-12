import { route } from '@/lib/roadmap';
import { suggest } from '@/lib/roadmap-sugestao';
import { aiRateLimit } from '@/lib/ai';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// proposta da IA para um campo (botão ✦ ao lado do microfone)
export const POST = route(async ({ req, user, body }) => {
  aiRateLimit(user.id);
  return suggest(user.id, await body(), req.signal);
});
