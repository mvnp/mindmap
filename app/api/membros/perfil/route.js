import { route } from '@/lib/roadmap';
import { lerPerfil, salvarPerfil } from '@/lib/membros-perfil';
export const dynamic = 'force-dynamic';

// os dados da própria pessoa: { nome, sobrenome, telefone, whatsapp, aniversario }. O e-mail, que é o login, não muda aqui
export const GET = route(({ user }) => lerPerfil(user.id));
export const PATCH = route(async ({ user, body }) => salvarPerfil(user.id, await body()));
