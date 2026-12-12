import { route, addFiles } from '@/lib/roadmap';
import { LIMITS } from '@/lib/conteudo';
import { AuthError } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// multipart/form-data com "arquivos" (vários)
export const POST = route(async ({ req, user, params }) => {
  const tooBig = () => new AuthError(413, `O envio passa de ${LIMITS.porEnvio / 1024 / 1024} MB`);
  if (Number(req.headers.get('content-length') || 0) > LIMITS.porEnvio + 1024 * 1024) throw tooBig();
  const files = [];
  for (const f of (await req.formData()).getAll('arquivos')) {
    if (typeof f !== 'string') files.push({ name: f.name, buf: Buffer.from(await f.arrayBuffer()) });
  }
  return addFiles(user.id, params.id, files);
});
