import { route } from '@/lib/roadmap';
import { friendlyError, aiRateLimit } from '@/lib/ai';
import { clienteDe } from '@/lib/landing';
export const dynamic = 'force-dynamic';

// confere a chave e o modelo que valem agora
export const POST = route(async ({ user }) => {
  aiRateLimit(user.id);
  const { client, settings } = clienteDe(user.id);
  try { const m = await client.models.retrieve(settings.model); return { ok: true, modelo: m.display_name || m.id }; } catch (e) { return { ok: false, error: friendlyError(e).error }; }
});
