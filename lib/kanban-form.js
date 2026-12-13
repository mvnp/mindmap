import { AuthError } from './auth.js';
import { LIMITS } from './conteudo.js';

// aceita também JSON puro, para quem não envia arquivo
export const formOuJson = async (req, campos) => (/^multipart\//i.test(req.headers.get('content-type') || '') ? cardForm(req, campos) : { dados: await req.json(), files: [] });
// formulário com arquivos: multipart com "dados" (JSON dos campos) e os arquivos. campos: nomes aceitos no envio; cada arquivo leva o seu em `campo`
export async function cardForm(req, campos = ['arquivos']) {
  if (Number(req.headers.get('content-length') || 0) > LIMITS.porEnvio + 1024 * 1024) throw new AuthError(413, `O envio passa de ${LIMITS.porEnvio / 1024 / 1024} MB`);
  let fd;
  try { fd = await req.formData(); } catch { throw new AuthError(400, 'requisição inválida'); }
  const dados = JSON.parse(String(fd.get('dados') || '{}')), files = [];
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new AuthError(400, 'requisição inválida');
  for (const campo of campos) for (const f of fd.getAll(campo)) if (typeof f !== 'string') files.push({ campo, name: f.name, buf: Buffer.from(await f.arrayBuffer()) });
  return { dados, files };
}
