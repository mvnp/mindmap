import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import RoadmapApp from '@/components/roadmap/RoadmapApp';
import SemFerramenta from '@/components/SemFerramenta';
import { pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { overview, getItem } from '@/lib/roadmap';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Roadmap' };

// /roadmap · ?p=<projeto> abre um projeto · ?r=<roadmap> abre um roteiro
export default async function RoadmapPage({ searchParams }) {
  const jar = await cookies(), sp = await searchParams;
  const user = userFromToken(jar.get(COOKIE)?.value);
  if (!user) redirect('/login?next=/roadmap');
  await barrarAluno(user, '/roadmap');
  if (!pode(user, 'roadmap')) return <SemFerramenta user={user} nome="Roadmap" />;
  let item = null;
  if (sp.r) { try { item = getItem(user.id, sp.r); } catch {} }   // não existe ou é de outra pessoa: abre a lista
  // as linhas do SQLite não são objetos comuns: passam por JSON para chegar ao componente do navegador
  const props = JSON.parse(JSON.stringify({ initial: overview(user.id), initialItem: item }));
  return <RoadmapApp user={user} {...props} initialProject={Number(sp.p) || null} initialView={['lista', 'mes'].find(v => v === jar.get('mm_rm_view')?.value) || 'cards'} initialModo={jar.get('mm_rm_modo')?.value === 'ver' ? 'ver' : 'editar'} initialSideOpen={jar.get('mm_rm_side')?.value === '1'} />;
}
