// Grava nome, endereço e a headline da página inicial de uma Academy (título, categoria, resumo, descrição e capa). Usado pelo master e por quem administra a Academy.
import { db } from './db.js';
import { MAX } from './membros-core.js';
import { areaDe, areaPedida, gravarNome } from './membros-areas.js';
import { comArquivos, linha, separar, texto, trocarArquivos } from './membros.js';
import { rm } from './conteudo.js';

const CAMPOS = { titulo: [linha, 'Título'], categoria: [linha, 'Categoria'], resumo: [texto, 'Resumo'], descricao: [texto, 'Descrição'] };
// Só muda o que foi enviado. b: { nome?, slug?, titulo?, categoria?, resumo?, descricao?, tirar?: ['headline'] } · files: a capa, com campo = 'headline'.
// alvo: id da Academy ou função que a cria. depois(id): o que mais entra na mesma transação
export function gravarArea(alvo, b, files = [], depois) {
  const f = Object.fromEntries(Object.entries(CAMPOS).filter(([k]) => b[k] !== undefined).map(([k, [ler, nome]]) => [k, ler(b[k], MAX[k], nome)])), k = Object.keys(f);
  const arq = separar('area', files);
  const [id, sair] = comArquivos(gravar => {
    const id = typeof alvo === 'function' ? alvo() : alvo; if (id === alvo) gravarNome(id, b);
    if (k.length) db.prepare(`UPDATE membros_areas SET ${k.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...k.map(c => f[c]), id);
    const sair = trocarArquivos('area', id, arq, { tirar: b.tirar }, gravar);
    depois?.(id); return [id, sair];
  });
  sair.forEach(rm); return id;
}
export const mudarArea = (user, id, b, files) => areaDe(gravarArea(areaPedida(user, id), b, files));
