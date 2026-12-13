import { route } from '@/lib/roadmap';
import { produtosDe } from '@/lib/landing-produtos';
export const dynamic = 'force-dynamic';

// os produtos que o dono das páginas pode mostrar nelas: os das Academies que administra e, para o master, também os do Catalog
export const GET = route(({ user }) => produtosDe(user));
