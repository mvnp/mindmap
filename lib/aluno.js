// O perfil ALUNO (ehAluno, em lib/ferramentas.js) entra pela Academy em que está inscrito, ou escolhe entre as dele. As outras ferramentas que tiver ficam no menu do perfil. Se abrir um link de fora do que é dele, sai da conta.
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, destroySession } from './auth.js';
import { areasDe, inscritoEm, projetosDe } from './membros-areas.js';
import { partesDe } from './membros-core.js';
import { db } from './db.js';
import { ehAluno, ferramentaDaPagina, permitidas, pode } from './ferramentas.js';

// o endereço é de uma ferramenta que ele não tem ou de uma Academy que não é dele? Endereço que não existe não conta: pode ser um link antigo da própria Academy
export function foraDoAluno(user, caminho) {
  const f = ferramentaDaPagina(caminho); if (f !== 'membros') return !f || !pode(user, f);
  const [a, b] = partesDe(caminho); if (!a || a === 'perfil') return false;
  const area = a === 'area' ? db.prepare('SELECT id FROM membros_areas WHERE slug = ?').get(b ?? '')?.id : db.prepare('SELECT area_id AS id FROM membros_projetos WHERE slug = ?').get(a)?.id;
  return !!area && !inscritoEm(user.id, area);
}

// para onde o aluno vai ao entrar: a Academy vem sempre antes das outras ferramentas. next: a página pedida antes do login, que só vale se for dele (ou um convite). /meus-mapas é só a entrada padrão
export function destinoDoAluno(user, next) {
  if (typeof next === 'string' && /^\/(?![/\\])/.test(next)) {
    try { const u = new URL(next, 'http://x'); if (u.origin === 'http://x' && (u.pathname === '/convite' || (!['/membros', '/meus-mapas'].includes(u.pathname) && !foraDoAluno(user, u.pathname)))) return u.pathname + u.search + u.hash; } catch { /* endereço inválido */ }
  }
  const areas = areasDe(user); if (areas.length) return areas.length === 1 ? areas[0].url : '/membros';   // com mais de uma, /membros pergunta qual
  return permitidas(user).find(f => f.id !== 'membros')?.href ?? '/membros';   // nenhuma Academy o liberou: abre a outra ferramenta que ele tem
}

// Toda página com login chama isto logo depois de ler o usuário. Se for um aluno fora do lugar, encerra a sessão e vai para o login.
// O Next carrega links antes do clique: nesse caso ninguém abriu nada, e a sessão continua
export async function barrarAluno(user, caminho) {
  if (!ehAluno(user) || !foraDoAluno(user, caminho)) return;
  const h = await headers();
  if (h.has('next-router-prefetch') || h.has('next-router-segment-prefetch') || /prefetch/.test(`${h.get('sec-purpose')} ${h.get('purpose')}`)) return;
  destroySession((await cookies()).get(COOKIE)?.value);
  redirect('/login?ok=fora');
}

// o aluno em /membros, ou num endereço que não existe mais: abre a Academy dele. true = está em mais de uma e precisa escolher
export function escolherAcademy(user, partes, busca) {
  const areas = areasDe(user), [a, b] = partes;
  if (a && (a === 'area' ? areas.some(x => x.slug === b) : Object.hasOwn(projetosDe(areas), a))) return false;
  if (a) redirect('/membros');
  if (areas.length === 1) { const q = new URLSearchParams(Object.entries(busca).flatMap(([k, v]) => [v].flat().map(x => [k, x ?? '']))).toString(); redirect(areas[0].url + (q ? `?${q}` : '')); }
  return areas.length > 1;
}
