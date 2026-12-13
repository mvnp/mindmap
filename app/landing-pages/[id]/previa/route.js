import { exigeFerramenta, fail, userFromRequest } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { ownPage } from '@/lib/landing';
import { renderPagina } from '@/lib/landing-render';
export const dynamic = 'force-dynamic';

// a página como o visitante verá, aberta pelo dono: dentro do editor e em nova aba
export async function GET(req, { params }) {
  const user = userFromRequest(req); if (!user) return Response.redirect(new URL('/login', req.url));
  await barrarAluno(user, '/landing-pages');
  try {
    exigeFerramenta(user, 'landing');
    const p = ownPage(user.id, (await params).id);
    return renderPagina(req, p, { base: '', previa: true, textos: new URL(req.url).searchParams.has('e'), arquivo: id => `/api/landing/paginas/${p.id}/arquivos/${id}`, capa: x => `/api/membros/arquivos/${x.headline.id}` });
  } catch (e) { return fail(e); }
}
