import { ehApp } from '@/lib/app';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import SemFerramenta from '@/components/SemFerramenta';
import Perfil from '@/components/membros/Perfil';
import { pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { arvore } from '@/lib/membros';
import { areasDe } from '@/lib/membros-areas';
import { lerPerfil } from '@/lib/membros-perfil';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Meu perfil' };

export default async function PerfilPage() {
  const app = ehApp(await headers());
  const user = userFromToken((await cookies()).get(COOKIE)?.value);
  if (!user) redirect('/login?next=%2Fmembros%2Fperfil');
  if (!pode(user, 'membros')) return <SemFerramenta app={app} user={user} nome="Academy" />;
  return <Perfil arvore={arvore(user, user.master && !app ? areasDe(user)[0]?.id : undefined, app)} dados={lerPerfil(user.id)} />;
}
