import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import CatalogApp from '@/components/catalog/CatalogApp';
import SemFerramenta from '@/components/SemFerramenta';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno } from '@/lib/aluno';
import { catalogo } from '@/lib/catalog';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Catalog' };

// /catalog: produtos e compras de todo o ecossistema. Só o master, porque um produto daqui libera ferramentas para qualquer conta
export default async function CatalogPage() {
  const user = userFromToken((await cookies()).get(COOKIE)?.value);
  if (!user) redirect('/login?next=/catalog');
  await barrarAluno(user, '/catalog');
  if (!user.master) return <SemFerramenta user={user} nome="Catalog" />;
  return <CatalogApp user={user} inicial={JSON.parse(JSON.stringify(catalogo(user)))} />;
}
