import { route } from '@/lib/roadmap';
import { listVersions, saveVersion } from '@/lib/landing';
export const dynamic = 'force-dynamic';

export const GET = route(({ user, params }) => listVersions(user.id, params.id));
// guarda a página como está agora: { rotulo }
export const POST = route(async ({ user, params, body }) => saveVersion(user.id, params.id, (await body()).rotulo));
