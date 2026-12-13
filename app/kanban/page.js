import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import KanbanApp from '@/components/kanban/KanbanApp';
import SemFerramenta from '@/components/SemFerramenta';
import { pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { listBoards, boardByUuid } from '@/lib/kanban';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kanban' };

// /kanban · ?q=<uuid> abre um quadro: meu, compartilhado comigo ou público · &card=<id> já abre o card (links do Mindmap e do Roadmap)
export default async function KanbanPage({ searchParams }) {
  const jar = await cookies(), { q, card } = await searchParams;
  const user = userFromToken(jar.get(COOKIE)?.value);
  if (!user) redirect(`/login?next=${encodeURIComponent(q ? `/kanban?q=${q}${card ? `&card=${card}` : ''}` : '/kanban')}`);
  await barrarAluno(user, '/kanban');
  if (!pode(user, 'kanban')) return <SemFerramenta user={user} nome="Kanban" />;
  const quadros = listBoards(user.id), aberto = q ? boardByUuid(user.id, q) : null;
  if (aberto && !quadros.some(x => x.id === aberto.id)) quadros.push(aberto);   // público, aberto pelo link
  return <KanbanApp user={user} initial={quadros} initialId={(aberto || quadros[0])?.id ?? null} initialCard={(aberto && Number(card)) || null} semAcesso={!!q && !aberto} initialSideOpen={jar.get('mm_kb_side')?.value === '1'} />;
}
