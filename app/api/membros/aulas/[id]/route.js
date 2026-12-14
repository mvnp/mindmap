import { after } from 'next/server';
import { completarFormatos } from '@/lib/membros-videos';
import { route } from '@/lib/roadmap';
import { getAula } from '@/lib/membros';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => {
  const aula = getAula(user, params.id);
  if (aula.video?.provedor === 'bunny') after(completarFormatos);
  return aula;
});
