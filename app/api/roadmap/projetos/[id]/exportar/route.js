import { route, exportProject } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// o projeto inteiro em um JSON (com os anexos, sem o token da API), para importar em outra instalação
export const GET = route(({ user, params }) => exportProject(user.id, params.id));
