import { route, projectForInvite, updateShare } from '@/lib/roadmap';
import { AuthError, rateLimit, baseUrl } from '@/lib/auth';
import { createInvites, parseEmails } from '@/lib/share';
export const dynamic = 'force-dynamic';

// convidar (só o dono): { emails: "a@x.com, b@y.com" | ["a@x.com", ...] }
export const POST = route(async ({ req, user, params, body }) => {
  const p = projectForInvite(user.id, params.id);
  rateLimit(`invite:${user.id}`, 20, 3600);
  const emails = parseEmails((await body()).emails);
  if (!emails.length) throw new AuthError(400, 'Informe ao menos um e-mail');
  const r = await createInvites({ tipo: 'roadmap', project: { id: p.id, name: p.nome, user_id: p.user_id }, inviter: user, emails, base: baseUrl(req) });
  // convidar para um projeto privado o torna acessível aos convidados
  if (r.enviados.length && p.visibilidade === 'privado') updateShare(user.id, p.id, { visibilidade: 'convidados' });
  return r;
});
