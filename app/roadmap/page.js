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

// /roadmap · ?p=<projeto> abre um projeto · ?u=<uuid> abre um projeto pelo link de compartilhamento · ?r=<roadmap> abre um roteiro
export default async function RoadmapPage({ searchParams }) {
  const jar = await cookies(), sp = await searchParams;
  const user = userFromToken(jar.get(COOKIE)?.value);
  const qs = ['p', 'u', 'r'].filter(k => sp[k]).map(k => `${k}=${encodeURIComponent(sp[k])}`).join('&');
  if (!user) redirect(`/login?next=${encodeURIComponent(qs ? `/roadmap?${qs}` : '/roadmap')}`);
  await barrarAluno(user, '/roadmap');
  if (!pode(user, 'roadmap')) return <SemFerramenta user={user} nome="Roadmap" />;
  let item = null;
  if (sp.r) { try { item = getItem(user.id, sp.r); } catch {} }   // não existe ou a pessoa não tem acesso: abre a lista
  // projeto público aberto pelo link (ou o projeto do roteiro aberto) entra na lista mesmo sem convite
  const initial = overview(user.id, item ? { projeto: item.projeto_id } : sp.u ? { uuid: sp.u } : {});
  const pelaUrl = sp.u ? initial.projetos.find(p => p.uuid === String(sp.u))?.id : Number(sp.p);
  // as linhas do SQLite não são objetos comuns: passam por JSON para chegar ao componente do navegador
  const props = JSON.parse(JSON.stringify({ initial, initialItem: item }));
  return <RoadmapApp user={user} {...props} initialProject={pelaUrl || null} semAcesso={!!sp.u && !pelaUrl} initialView={['lista', 'mes'].find(v => v === jar.get('mm_rm_view')?.value) || 'cards'} initialModo={jar.get('mm_rm_modo')?.value === 'ver' ? 'ver' : 'editar'} initialSideOpen={jar.get('mm_rm_side')?.value === '1'} />;
}
