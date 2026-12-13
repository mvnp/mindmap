import { route } from '@/lib/roadmap';
import { suggest } from '@/lib/funcionalidades-sugestao';
import { aiRateLimit } from '@/lib/ai';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// proposta da IA para um campo do modal de edição (botão ✦): só o master edita
export const POST = route(async ({ req, user, params, body }) => {
  aiRateLimit(user.id);
  return suggest(user.id, params.ferramenta, await body(), req.signal);
}, { master: true });
