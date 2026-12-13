'use client';
// "Ver o que vai para a IA": os blocos do pedido de criação, montados com as mesmas funções do envio de verdade (lib/landing-ai.js e tools.js).
import { useState } from 'react';
import { partesDoPrompt } from '@/lib/landing-ai';
import { GERAR, REQUISITOS_PADRAO, ancoras, arrumarHashtags, briefingCheio, briefingTexto, slugDe } from '@/lib/landing-core';
import { Modal } from '../roadmap/Modals';
import { partesDaPagina } from './tools';

// f: o formulário como está na tela · pagina: a já salva, ou nada · secoes: [{ id?, tipo, nome, on }] · novos: arquivos ainda não enviados · config: prompts gerais
export default function EnvioModal({ f, pagina, secoes, novos = [], config, onClose }) {
  const [copiado, setCopiado] = useState('');
  const html = new Map((pagina?.secoes || []).map(s => [s.id, s.html])), l = secoes.filter(s => s.on || s.id).map((s, i) => ({ ...s, id: s.id || `n${i}`, novo: !s.id, ativo: s.on, html: html.get(s.id) || '' })), anc = ancoras(l);
  const p = {
    situacao: 'rascunho', css: '', anotacoes: '', avaliacoes: [], marcadores: [], requisitos: REQUISITOS_PADRAO.map(([grupo, nome, peso, descricao]) => ({ grupo, nome, peso, descricao })).sort((a, b) => b.peso - a.peso), ...pagina,
    ...f, hashtags: arrumarHashtags(f.hashtags), slug: f.slug || slugDe(f.titulo) || 'pagina', secoes: l.map(s => ({ ...s, ancora: anc.get(s.id), id: s.novo ? undefined : s.id })), arquivos: [...(pagina?.arquivos || []), ...novos.map(a => ({ nome: a.name, tamanho: a.size }))],
  };
  const partes = partesDoPrompt({ geral: config.prompt, design: config.design_prompt, pagina: f.prompt, designPagina: f.design_prompt, briefing: briefingTexto(f.briefing) }), doBloco = b => partes.filter(x => x.bloco === b).map(x => x.texto), est = partesDaPagina(p), novaPagina = !pagina?.secoes.some(s => s.html && s.tipo !== 'vsl');
  const blocos = [
    ['Briefing da landing page', 'Vale mais que os outros dois. Só os campos preenchidos.', briefingCheio(f.briefing) ? doBloco('briefing') : []],
    ['Dados da landing page', 'O cadastro, o vídeo, as seções e os anexos, que a IA abre e lê antes de escrever.', [est.dados, ...doBloco('pagina'), est.codigo]],
    ['Prompt padrão', 'As regras do sistema e os seus prompts gerais, de “⚙ Configurar IA”.', doBloco('padrao')],
    ['Também vai junto', novaPagina ? 'Os critérios da nota e o pedido de criação.' : 'Os critérios da nota. O pedido é o que você escrever no chat.', [est.criterios, ...(novaPagina ? [`Pedido: ${GERAR}`] : [])]],
  ].map(([nome, dica, t]) => ({ nome, dica, texto: t.join('\n\n') }));
  const copiar = async () => { try { await navigator.clipboard.writeText(blocos.map(b => `===== ${b.nome} =====\n${b.texto || '(vazio)'}`).join('\n\n')); setCopiado('Copiado ✓'); } catch { setCopiado('Não foi possível copiar.'); } };
  return (
    <Modal title="O que vai para a IA" onClose={onClose} wide>
      <div className="rm-form">
        <p className="ct-hint">Em ordem de importância: se dois blocos disserem coisas diferentes, vale o de cima.</p>
        {blocos.map((b, i) => <details key={b.nome} className="lp-envio" open={i < 2}><summary><b>{b.nome}</b><small>{b.texto ? `${b.texto.length.toLocaleString('pt-BR')} caracteres` : 'vazio'}</small></summary><small>{b.dica}</small>{b.texto ? <pre tabIndex={0}>{b.texto}</pre> : <p className="rpanel-empty">Nada preenchido: este bloco não vai.</p>}</details>)}
        <div className="modal-actions"><span className="msg good" role="status">{copiado}</span><button type="button" onClick={copiar}>Copiar tudo</button><button type="button" className="primary" onClick={onClose}>Fechar</button></div>
      </div>
    </Modal>
  );
}
