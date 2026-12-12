import { route } from '@/lib/roadmap';
import { coverPrompt } from '@/lib/roadmap-capa';
import { aiRateLimit } from '@/lib/ai';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// { tipo: 'youtube' | 'reels' } → prompt de uma imagem: a capa deste roteiro
export const POST = route(async ({ req, user, params, body }) => {
  aiRateLimit(user.id);
  return coverPrompt(user.id, params.id, await body(), req.signal);
});
