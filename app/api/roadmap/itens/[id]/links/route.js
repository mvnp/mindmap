import { route, addLink } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// { url, titulo?, tipo? } · vídeos do YouTube são reconhecidos pela URL
export const POST = route(async ({ user, params, body }) => addLink(user.id, params.id, await body()));
