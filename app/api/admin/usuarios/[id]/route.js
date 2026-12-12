import { route } from '@/lib/roadmap';
import { sessionTokenOf } from '@/lib/auth';
import { editUser, removeUser } from '@/lib/usuarios';
export const dynamic = 'force-dynamic';

// PATCH: formulário inteiro ou só { bloqueado } · DELETE: exclui a conta e tudo o que é dela. Somente master
export const PATCH = route(async ({ req, user, params, body }) => editUser(user, params.id, await body(), sessionTokenOf(req)), { master: true });
export const DELETE = route(({ user, params }) => removeUser(user, params.id), { master: true });
