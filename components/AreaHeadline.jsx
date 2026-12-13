'use client';
// Os campos da headline da página inicial de uma Academy. Servem ao formulário do master (Funções admin) e ao de quem administra a Academy.
import { IMAGENS, MAX } from '@/lib/membros-core';
import { call } from './api';
import Capa from './membros/Capa';
import AiField from './roadmap/AiField';

export const HEADLINE = ['titulo', 'categoria', 'resumo', 'descricao'];
const MAX_ARQ = 25 * 1024 * 1024;
// o corpo do envio: os campos em "dados" e a capa, se for nova
export function envioArea(dados, capa) {
  const fd = new FormData(); fd.append('dados', JSON.stringify({ ...dados, ...(capa === null && { tirar: ['headline'] }) }));
  if (capa) fd.append('headline', capa, capa.name); return fd;
}

// f: { nome, titulo, categoria, resumo, descricao } · set(campo)(valor) · salva: id da capa atual · capa: undefined (a salva) | null (tirar) | File
export default function AreaHeadline({ f, set, salva, capa, onCapa, onErro, disabled }) {
  const ai = { call, url: '/api/membros/sugerir', semPesquisa: true, extra: { nivel: 'area' }, contexto: { 'Nome da Academy': f.nome, 'Título': f.titulo, Categoria: f.categoria, Resumo: f.resumo, 'Descrição': f.descricao } };
  const campo = (k, rotulo, extra) => <label>{rotulo}<AiField ai={ai} campo={k} disabled={disabled} maxLength={MAX[k]} value={f[k]} onChange={set(k)} {...extra} /></label>;
  const [nome, prop, px] = IMAGENS.headline;
  return (
    <fieldset className="ars-head">
      <legend>Headline da página inicial</legend>
      <small>O banner que abre a Academy. Em branco, a página destaca a próxima aula de cada aluno.</small>
      {campo('titulo', 'Título', { placeholder: 'Ex.: Domine a tecnologia que move o mercado' })}
      {campo('categoria', 'Categoria', { placeholder: 'Ex.: Programação e IA. Aparece pequena, acima do título' })}
      {campo('resumo', 'Resumo', { multiline: true, rows: 2, placeholder: 'Uma ou duas frases, logo abaixo do título' })}
      {campo('descricao', 'Descrição', { multiline: true, rows: 4, placeholder: 'O que há na Academy, para quem é e o que a pessoa leva' })}
      <Capa titulo={nome} dica={`Deitada, ocupa o banner inteiro. O texto fica à esquerda. Ideal: ${px} px.`} prop={prop} salva={salva && { id: salva }} nova={capa} disabled={disabled} onChange={v => (v?.size > MAX_ARQ ? onErro(`“${v.name}” passa de 25 MB.`) : onCapa(v))} />
    </fieldset>
  );
}
