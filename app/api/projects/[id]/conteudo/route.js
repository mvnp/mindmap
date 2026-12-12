import { projectRole, canEditProject } from '@/lib/db';
import { listContents, duplicateContents } from '@/lib/conteudo';
import { withAuth } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// resumo dos blocos que têm conteúdo (para os selos): qualquer um com acesso ao projeto
export const GET = withAuth(async (_req, { params }, user) => {
  const id = Number((await params).id);
  if (!projectRole(user.id, id)) return Response.json({ error: 'projeto não encontrado' }, { status: 404 });
  return Response.json(listContents(id));
});

// colar blocos: copia o conteúdo de cada bloco de origem para a cópia. Corpo: { duplicar: [{ from, to }] }
export const POST = withAuth(async (req, { params }, user) => {
  const id = Number((await params).id);
  if (!canEditProject(user.id, id)) return Response.json({ error: 'projeto não encontrado' }, { status: 404 });
  try {
    const b = await req.json();
    const pairs = (Array.isArray(b.duplicar) ? b.duplicar : []).filter(p => p && p.from && p.to).map(p => ({ from: String(p.from), to: String(p.to) }));
    return Response.json({ ok: true, copiados: duplicateContents(id, pairs, user.id) });
  } catch (e) { console.error('conteudo/duplicar:', e); return Response.json({ error: 'erro ao copiar o conteúdo' }, { status: 500 }); }
});
