import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import SemFerramenta from '@/components/SemFerramenta';
import { permitidas, pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { listProjects, createProject, getProjectUuid } from '@/lib/db';

export const dynamic = 'force-dynamic';

// "Meus mapas": sem sessão vai para o login; com sessão abre o primeiro projeto (cada projeto tem URL única /p/<uuid>)
export default async function Page() {
  const user = userFromToken((await cookies()).get(COOKIE)?.value);
  if (!user) redirect('/login?next=%2Fmeus-mapas');
  await barrarAluno(user, '/meus-mapas');
  // é o destino padrão do login: quem não usa o Mindmap vai para a primeira ferramenta liberada
  if (!pode(user, 'mindmap')) { const f = permitidas(user)[0]; if (f) redirect(f.href); return <SemFerramenta user={user} />; }
  const all = listProjects(user.id);
  const mine = all.find(p => p.papel === 'owner');
  const uuid = mine ? mine.uuid : getProjectUuid(createProject('Meu primeiro projeto', null, user.id));
  redirect(`/p/${uuid}`);
}
