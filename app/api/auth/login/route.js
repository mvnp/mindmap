import { checkLogin, createSession, sessionCookie, rateLimit, clientIp, publicUser, fail } from '@/lib/auth';
import { destinoDoAluno } from '@/lib/aluno';
import { destinoDe, ehAluno } from '@/lib/ferramentas';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const b = await req.json();
    rateLimit(`login-ip:${clientIp(req)}`, 30, 15 * 60);
    rateLimit(`login:${clientIp(req)}:${String(b?.email ?? '').toLowerCase()}`, 8, 15 * 60);
    const u = checkLogin(b?.email, b?.senha);
    const { token, maxAge } = createSession(u.id);
    // aluno: o destino já considera a página pedida (next), que pode não ser da Academy dele
    const user = publicUser(u), aluno = ehAluno(user);
    return Response.json({ user, aluno, destino: aluno ? destinoDoAluno(user, b?.next) : destinoDe(user) }, { headers: { 'Set-Cookie': sessionCookie(req, token, maxAge) } });
  } catch (e) { return fail(e); }
}
