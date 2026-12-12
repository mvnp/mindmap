import { route, overview } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// categorias, projetos (com diretivas e lista de roadmaps) e opções de modelo
export const GET = route(({ user }) => overview(user.id));
