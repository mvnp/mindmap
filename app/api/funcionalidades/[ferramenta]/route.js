import { AuthError, exigeFerramenta } from '@/lib/auth';
import { COM_PAINEL, SEGURANCA, listar } from '@/lib/funcionalidades';
import { route } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// quem usa a ferramenta vê a lista. A Academy é a vitrine do professor: nela, só o master. A de segurança também é só dele
export const GET = route(async ({ user, params: { ferramenta } }) => {
  if (!COM_PAINEL.includes(ferramenta)) throw new AuthError(404, 'não encontrado');
  if ((ferramenta === 'membros' || ferramenta === SEGURANCA) && !user.master) throw new AuthError(403, 'acesso restrito ao master');
  if (ferramenta !== SEGURANCA) exigeFerramenta(user, ferramenta);
  return listar(ferramenta);
});
