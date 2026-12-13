import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import LandingApp from '@/components/landing/LandingApp';
import SemFerramenta from '@/components/SemFerramenta';
import { pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { overview, getPage } from '@/lib/landing';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Landing Pages' };

// /landing-pages · ?l=<id> abre uma página
export default async function LandingPages({ searchParams }) {
  const user = userFromToken((await cookies()).get(COOKIE)?.value), sp = await searchParams;
  if (!user) redirect('/login?next=/landing-pages');
  await barrarAluno(user, '/landing-pages');
  if (!pode(user, 'landing')) return <SemFerramenta user={user} nome="Landing Pages" />;
  let pagina = null;
  if (sp.l) { try { pagina = getPage(user.id, sp.l); } catch {} }   // não existe ou é de outra pessoa: abre a lista
  // as linhas do SQLite não são objetos comuns: passam por JSON para chegar ao componente do navegador
  return <LandingApp user={user} {...JSON.parse(JSON.stringify({ initial: overview(user.id), inicial: pagina }))} />;
}
