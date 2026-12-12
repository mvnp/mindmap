import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import SemFerramenta from '@/components/SemFerramenta';
import Tela from '@/components/membros/Tela';
import { pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { arvore } from '@/lib/membros';
import { areasDe, projetosDe } from '@/lib/membros-areas';
import { areaDaRota, partesDe } from '@/lib/membros-core';
import { produtosPara } from '@/lib/membros-produtos';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Área de membros' };

// /membros · /membros/area/<área> · /membros/<projeto>/<curso>/<categoria>/<módulo>/<aula>: quem lê o endereço é a tela, que troca de aula sem recarregar
export default async function MembrosPage({ params }) {
  const user = userFromToken((await cookies()).get(COOKIE)?.value), { slug = [] } = await params;
  if (!user) redirect(`/login?next=${encodeURIComponent(['/membros', ...slug].join('/'))}`);
  if (!pode(user, 'membros')) return <SemFerramenta user={user} nome="Área de membros" />;
  // o master carrega uma área por vez
  const areas = user.master ? areasDe(user) : [], area = user.master ? areaDaRota(partesDe(`/membros/${slug.join('/')}`), areas, projetosDe(areas), true)?.id : undefined;
  return <Tela arvore={arvore(user, area)} produtos={produtosPara(user, area)} />;
}
