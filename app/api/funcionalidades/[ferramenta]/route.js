import { AuthError, exigeFerramenta } from '@/lib/auth';
import { COM_PAINEL, listar } from '@/lib/funcionalidades';
import { route } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// quem usa a ferramenta vê a lista. A Academy é a vitrine do professor: nela, só o master
export const GET = route(async ({ user, params: { ferramenta } }) => {
  if (!COM_PAINEL.includes(ferramenta)) throw new AuthError(404, 'não encontrado');
  if (ferramenta === 'membros' && !user.master) throw new AuthError(403, 'acesso restrito ao master');
  exigeFerramenta(user, ferramenta);
  return listar(ferramenta);
});
