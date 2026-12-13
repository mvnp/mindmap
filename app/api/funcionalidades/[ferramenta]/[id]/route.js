import { editar, marcar } from '@/lib/funcionalidades';
import { route } from '@/lib/roadmap';
export const dynamic = 'force-dynamic';

// PATCH, só o master: { checked } marca ou desmarca como desenvolvida; { titulo, descricao, ajuda, importancia, urgencia, complexidade } edita e devolve a funcionalidade
export const PATCH = route(async ({ params: { ferramenta, id }, body }) => {
  const b = await body();
  if (typeof b?.checked === 'boolean') return marcar(ferramenta, id, b.checked);
  return editar(ferramenta, id, b);
}, { master: true });
