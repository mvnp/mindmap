import { route, projectClient } from '@/lib/roadmap';
import { aiRateLimit, friendlyError } from '@/lib/ai';
export const dynamic = 'force-dynamic';

// testa o token e o modelo do projeto (não gera texto, não gasta tokens)
export const POST = route(async ({ user, params }) => {
  aiRateLimit(user.id);
  const { client, settings } = projectClient(user.id, params.id);
  try { const m = await client.models.retrieve(settings.model); return { ok: true, modelo: m?.display_name || settings.model }; }
  catch (e) { return { ok: false, error: friendlyError(e).error }; }
});
