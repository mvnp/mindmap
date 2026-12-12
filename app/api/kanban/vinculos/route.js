import { route } from '@/lib/roadmap';
import { projectRole } from '@/lib/db';
import { AuthError, exigeFerramenta } from '@/lib/auth';
import { listLinks } from '@/lib/kanban';
import { enviar } from '@/lib/kanban-envio';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// cards vinculados: ?mapa=<id do projeto> ou, sem parâmetro, os dos roadmaps do usuário
export const GET = route(({ req, user }) => {
  const mapa = new URL(req.url).searchParams.get('mapa');
  exigeFerramenta(user, mapa ? 'mindmap' : 'roadmap');
  if (mapa && !projectRole(user.id, Number(mapa))) throw new AuthError(404, 'não encontrado');
  return listLinks(user.id, { mapa });
});
// envia um tópico do mapa ou um roadmap para um quadro (campos em lib/kanban-envio.js)
export const POST = route(async ({ user, body }) => { const b = await body(); exigeFerramenta(user, b.tipo === 'mapa' ? 'mindmap' : 'roadmap'); return enviar(user, b); });
