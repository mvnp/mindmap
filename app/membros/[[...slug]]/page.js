import { ehApp } from '@/lib/app';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import SemFerramenta from '@/components/SemFerramenta';
import Tela from '@/components/membros/Tela';
import EscolherAcademy from '@/components/membros/EscolherAcademy';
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
  const app = ehApp(await headers());
  const user = userFromToken((await cookies()).get(COOKIE)?.value), { slug = [] } = await params;
  if (!user) redirect(`/login?next=${encodeURIComponent(['/membros', ...slug].join('/'))}`);
  if (!pode(user, 'membros')) return <SemFerramenta app={app} user={user} nome="Academy" />;
  const caminho = `/membros/${slug.join('/')}`; await barrarAluno(user, caminho);
  if (ehAluno(user) && escolherAcademy(user, partesDe(caminho), await searchParams)) return <EscolherAcademy />;
  // No app, o início do master reúne todas as Academies. Uma rota específica filtra só a Academy aberta.
  const areas = user.master ? areasDe(user) : [];
  const area = user.master ? areaDaRota(partesDe(caminho), areas, projetosDe(areas), !app)?.id : undefined;
  return <Tela arvore={arvore(user, area, app)} produtos={app ? [] : produtosPara(user, area)} />;
}
