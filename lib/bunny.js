// Bunny Stream: a conversa com a API de vídeos. Só no servidor: as chaves nunca vão para o navegador, que recebe assinaturas com prazo.
// Quem pode o quê e o que fica no banco: lib/membros-videos.js.
import crypto from 'node:crypto';
import { AuthError } from './auth.js';

const env = process.env, API = 'https://video.bunnycdn.com', PLAYER = 'https://player.mediadelivery.net/embed';
// BUNNY_SECOND_API_KEY = a chave da biblioteca (não a da conta) · BUNNY_TOKEN_KEY = a que assina o player. Veja .env.example
const cfg = () => ({ lib: env.BUNNY_VIDEO_LIBRARY, chave: env.BUNNY_SECOND_API_KEY, token: env.BUNNY_TOKEN_KEY, cdn: env.BUNNY_CDN_HOSTNAME || env.BUNNY_CND_HOSTNAME });
export const ligada = () => { const c = cfg(); return !!(c.lib && c.chave && c.token); };
const sha = t => crypto.createHash('sha256').update(t).digest('hex'), daqui = s => Math.floor(Date.now() / 1000) + s;

// null = não existe lá
async function api(method, caminho, corpo) {
  const { lib, chave } = cfg(); if (!ligada()) throw new AuthError(503, 'O envio de vídeos ainda não foi configurado neste servidor (variáveis BUNNY_ do .env).');
  let r;
  try { r = await fetch(`${API}/library/${lib}${caminho}`, { method, headers: { AccessKey: chave, accept: 'application/json', 'content-type': 'application/json' }, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(20000) }); }
  catch { throw new AuthError(502, 'A Bunny não respondeu. Tente de novo em instantes.'); }
  if (r.status === 404) return null;
  if (!r.ok) { console.error('bunny:', method, caminho, r.status, (await r.text().catch(() => '')).slice(0, 300)); throw new AuthError(502, `A Bunny recusou o pedido (erro ${r.status}).`); }
  return r.json().catch(() => ({}));
}

/* ---------- vídeos ---------- */
export const verVideo = guid => api('GET', `/videos/${guid}`);
export const criarVideo = async (title, collectionId) => { const v = await api('POST', '/videos', { title, collectionId }); if (!v?.guid) throw new AuthError(502, 'A Bunny não criou o vídeo. Tente de novo.'); return v.guid; };
export const mudarVideo = (guid, title, collectionId) => api('POST', `/videos/${guid}`, { title, collectionId });
export const apagarVideo = guid => api('DELETE', `/videos/${guid}`);   // já apagado também responde ok

/* ---------- pastas (coleções). Não há função para apagar, de propósito: na Bunny, apagar a pasta apaga os vídeos que estão nela ---------- */
export const verPasta = id => api('GET', `/collections/${id}`);
export const criarPasta = async name => { const c = await api('POST', '/collections', { name }); if (!c?.guid) throw new AuthError(502, 'A Bunny não criou a pasta. Tente de novo.'); return c.guid; };
export const renomearPasta = (id, name) => api('POST', `/collections/${id}`, { name });

/* ---------- assinaturas ---------- */
// o navegador envia o arquivo direto para a Bunny (protocolo TUS, que retoma de onde parou). Vale 48 horas e só para este vídeo
export function assinarEnvio(guid) {
  const { lib, chave } = cfg(), expira = daqui(48 * 3600);
  return { endpoint: `${API}/tusupload`, headers: { AuthorizationSignature: sha(lib + chave + expira + guid), AuthorizationExpire: String(expira), VideoId: guid, LibraryId: String(lib) } };
}
// endereço do player. A assinatura vale 6 horas
export function assinarPlayer(guid) { const { lib, token } = cfg(), expira = daqui(6 * 3600); return `${PLAYER}/${lib}/${guid}?token=${sha(token + guid + expira)}&expires=${expira}`; }
// como o vídeo fica gravado na aula: sem assinatura, só identifica
export const linkDe = guid => `${PLAYER}/${cfg().lib}/${guid}`;
export const miniaturaDe = (guid, arquivo) => (cfg().cdn && arquivo ? `https://${cfg().cdn}/${guid}/${arquivo}` : null);
