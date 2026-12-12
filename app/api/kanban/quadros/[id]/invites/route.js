import { route } from '@/lib/roadmap';
import { AuthError, rateLimit, baseUrl } from '@/lib/auth';
import { boardForInvite, updateShare } from '@/lib/kanban';
import { createInvites, parseEmails } from '@/lib/share';
export const dynamic = 'force-dynamic';

// convidar (só o dono): { emails: "a@x.com, b@y.com" | ["a@x.com", ...] }
export const POST = route(async ({ req, user, params, body }) => {
  const q = boardForInvite(user.id, params.id);
  rateLimit(`invite:${user.id}`, 20, 3600);
  const emails = parseEmails((await body()).emails);
  if (!emails.length) throw new AuthError(400, 'Informe ao menos um e-mail');
  const r = await createInvites({ tipo: 'quadro', project: { id: q.id, name: q.nome, user_id: q.user_id }, inviter: user, emails, base: baseUrl(req) });
  // convidar para um quadro privado o torna acessível aos convidados
  if (r.enviados.length && q.visibilidade === 'privado') updateShare(user.id, q.id, { visibilidade: 'convidados' });
  return r;
});
