import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import SemFerramenta from '@/components/SemFerramenta';
import Tela from '@/components/membros/Tela';
import EscolherAcademy from '@/components/membros/EscolherAcademy';
import { ehApp, paraApp } from '@/lib/app';
import { ehAluno, pode } from '@/lib/ferramentas';
import { userFromToken, COOKIE } from '@/lib/auth';
import { barrarAluno, escolherAcademy } from '@/lib/aluno';
import { arvore } from '@/lib/membros';
import { areasDe, projetosDe } from '@/lib/membros-areas';
import { areaDaRota, partesDe } from '@/lib/membros-core';
import { produtosPara } from '@/lib/membros-produtos';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Academy' };

// /membros · /membros/area/<Academy> · /membros/<projeto>/<curso>/<categoria>/<módulo>/<aula>: quem lê o endereço é a tela, que troca de aula sem recarregar
export default async function MembrosPage({ params, searchParams }) {
  const user = userFromToken((await cookies()).get(COOKIE)?.value), { slug = [] } = await params;
  if (!user) redirect(`/login?next=${encodeURIComponent(['/membros', ...slug].join('/'))}`);
  if (!pode(user, 'membros')) return <SemFerramenta user={user} nome="Academy" />;
  const caminho = `/membros/${slug.join('/')}`; await barrarAluno(user, caminho);
  const app = ehApp(await headers());   // no aplicativo, todo perfil usa a interface de aluno
  if ((app || ehAluno(user)) && escolherAcademy(user, partesDe(caminho), await searchParams)) return <EscolherAcademy />;
  // o master carrega uma Academy por vez
  const areas = user.master ? areasDe(user) : [], area = user.master ? areaDaRota(partesDe(caminho), areas, projetosDe(areas), true)?.id : undefined;
  if (app) return <Tela arvore={paraApp(arvore(user, area), user)} produtos={[]} />;
  return <Tela arvore={arvore(user, area)} produtos={produtosPara(user, area)} />;
}
