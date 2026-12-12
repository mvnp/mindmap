import { AuthError } from './auth.js';
import { LIMITS } from './conteudo.js';

// formulário do card: multipart com "dados" (JSON dos campos) e "arquivos" (vários)
export async function cardForm(req) {
  if (Number(req.headers.get('content-length') || 0) > LIMITS.porEnvio + 1024 * 1024) throw new AuthError(413, `O envio passa de ${LIMITS.porEnvio / 1024 / 1024} MB`);
  let fd;
  try { fd = await req.formData(); } catch { throw new AuthError(400, 'requisição inválida'); }
  const dados = JSON.parse(String(fd.get('dados') || '{}')), files = [];
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new AuthError(400, 'requisição inválida');
  for (const f of fd.getAll('arquivos')) if (typeof f !== 'string') files.push({ name: f.name, buf: Buffer.from(await f.arrayBuffer()) });
  return { dados, files };
}
