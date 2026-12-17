import { route, overview } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// categorias, projetos (com diretivas e lista de roadmaps) e opções de modelo · ?u=<uuid> inclui um projeto público aberto pelo link
export const GET = route(({ req, user }) => overview(user.id, { uuid: new URL(req.url).searchParams.get('u') }));
