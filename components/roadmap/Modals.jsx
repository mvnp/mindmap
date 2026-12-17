'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AiField from './AiField';

export const FORMATOS = ['Reels / TikTok / Shorts', 'YouTube', 'Stories', 'Anúncio', 'VSL (vídeo de vendas)', 'Live', 'Podcast', 'Aula / Webinar'];

// onKey: teclas próprias da janela (as demais não passam para a página)
export function Modal({ title, onClose, busy, wide, className = '', onKey, children }) {
  const box = useRef(null);
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus(); }, []);
  return (
    <div className="modal-bg ui" onPointerDown={e => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={box} tabIndex={-1} className={`modal rm-modal${wide ? ' wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}
        onKeyDown={e => { if (e.key === 'Escape' && !busy) onClose(); else onKey?.(e); e.stopPropagation(); }}>
        <div className="rm-modal-h"><h3>{title}</h3><button type="button" className="ct-x" title="Fechar" disabled={busy} onClick={onClose}>×</button></div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, text, label = 'Excluir', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => { setBusy(true); try { await onConfirm(); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <p className="warn">{text}</p>
      <div className="modal-actions">
        <span className="msg bad">{err}</span>
        <button autoFocus onClick={onClose} disabled={busy}>Cancelar</button>
        <button className="danger" disabled={busy} onClick={ok}>{label}</button>
      </div>
    </Modal>
  );
}

/* ---------- categoria ---------- */
const CORES = ['#e5484d', '#ffb454', '#e8c53a', '#3fbf8f', '#5b8def', '#a77bf3', '#555555'];
function CategoryModal({ ia, call, categorias, onSaved, onChanged, onClose }) {
  const [nome, setNome] = useState(''), [cor, setCor] = useState(CORES[0]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [del, setDel] = useState(null);   // categoria com a exclusão pedida: o segundo clique confirma
  const run = async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const save = () => run(async () => { const c = await call('/api/roadmap/categorias', 'POST', { nome, cor }); await onChanged(); onSaved(c); onClose(); });
  const remove = id => (del === id ? run(async () => { await call(`/api/roadmap/categorias/${id}`, 'DELETE'); setDel(null); await onChanged(); }) : setDel(id));
  return (
    <Modal title="Nova categoria" onClose={onClose} busy={busy}>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); e.stopPropagation(); save(); }}>
        <label>Nome<AiField ai={{ call, extra: ia?.extra, contexto: { ...ia?.contexto, 'Categorias que já existem': categorias.map(c => c.nome).join(', ') } }} campo="categoria.nome" autoFocus maxLength={60} value={nome} onChange={setNome} placeholder="Ex.: Lançamento" /></label>
        <div className="rm-cores">{CORES.map(c => <button type="button" key={c} aria-label={`Cor ${c}`} aria-pressed={c === cor} className={c === cor ? 'cur' : ''} style={{ background: c }} onClick={() => setCor(c)} />)}</div>
        {categorias.length > 0 && (
          <div className="rm-cats"><small>Já existem (valem para projetos e roadmaps):</small>
            {categorias.map(c => (
              <span key={c.id} className="rm-cat" style={{ '--c': c.cor }}>{c.nome}
                <button type="button" disabled={busy} title={del === c.id ? 'Clique de novo para excluir. Projetos e roadmaps dela ficam sem categoria' : 'Excluir categoria'} onClick={() => remove(c.id)}>{del === c.id ? 'excluir?' : '×'}</button>
              </span>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <span className="msg bad">{err}</span>
          <button type="button" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="primary" disabled={busy || !nome.trim()}>Salvar</button>
        </div>
      </form>
    </Modal>
  );
}

// select de categoria com (+), que abre o modal e já deixa a categoria nova escolhida.
// O modal vai para o <body> (portal): este select costuma estar dentro de outro formulário.
// semNova: projeto compartilhado por outra pessoa, que só usa as categorias do dono
export function CategorySelect({ ia, value, onChange, categorias, call, onChanged, disabled, semNova }) {
  const [novo, setNovo] = useState(false);
  return (
    <span className="rm-catsel">
      <select value={categorias.some(c => c.id === value) ? value : ''} disabled={disabled} aria-label="Categoria" onChange={e => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Sem categoria</option>
        {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </select>
      {!semNova && <button type="button" className="rm-plus" title="Nova categoria" aria-label="Nova categoria" disabled={disabled} onClick={() => setNovo(true)}>＋</button>}
      {novo && createPortal(<CategoryModal ia={ia} call={call} categorias={categorias} onChanged={onChanged} onSaved={c => onChange(c.id)} onClose={() => setNovo(false)} />, document.body)}
    </span>
  );
}

// o campo corta o que passa do limite ao colar: avisa quando isso pode ter acontecido
const Conta = ({ n, max }) => <small className={n >= max ? 'rm-cheio' : undefined}>{n}/{max}{n >= max && ' · Limite atingido: confira se o fim do texto foi cortado.'}</small>;

/* ---------- projeto: dados + IA (token, modelo, prompt) ---------- */
export function ProjectModal({ projeto, opcoes, categorias, temChaveUsuario, podeModelo, call, onChanged, onSaved, onClose }) {
  const [f, setF] = useState({
    nome: projeto?.nome || '', descricao: projeto?.descricao || '', categoria_id: projeto?.categoria_id ?? null,
    model: projeto?.model || opcoes.modelo, effort: projeto?.effort || opcoes.effort, prompt: projeto?.prompt || '', design_prompt: projeto?.design_prompt || '',
  });
  const [apiKey, setApiKey] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const [cur, setCur] = useState(projeto);   // depois de "Salvar e testar" num projeto novo, continua editando o que foi criado
  const set = k => v => setF(x => ({ ...x, [k]: v }));
  // modelo e raciocínio: só o master ou quem usa chave própria (o servidor diz; a digitada agora já destrava, e ele confere ao salvar)
  const salvo = cur ? cur.podeModelo : podeModelo, livre = salvo || !!apiKey.trim();
  const save = async extra => {
    const novo = !cur, { model, effort, ...resto } = f, escolha = livre && !extra?.removerChave && { model, effort };
    const p = await call(novo ? '/api/roadmap/projetos' : `/api/roadmap/projetos/${cur.id}`, novo ? 'POST' : 'PATCH', { ...resto, ...escolha, categoria_id: categorias.some(c => c.id === f.categoria_id) ? f.categoria_id : null, apiKey, ...extra });
    setCur(p); setF(x => ({ ...x, model: p.model, effort: p.effort })); setApiKey(''); await onChanged(); onSaved(p, novo);
    return p;
  };
  const run = async fn => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ t: e.message }); } setBusy(false); };
  const test = () => run(async () => {
    const p = await save(), d = await call(`/api/roadmap/projetos/${p.id}/testar`, 'POST', {});
    setMsg(d.ok ? { t: `Conectado ✓ (${d.modelo})`, ok: true } : { t: d.error });
  });
  const ai = { call, extra: { projeto: cur?.id, apiKey, model: f.model, effort: f.effort },
    contexto: { 'Nome do projeto': f.nome, 'Descrição do projeto': f.descricao, 'Instruções permanentes do projeto': f.prompt, Categoria: categorias.find(c => c.id === f.categoria_id)?.nome } };
  const keyHint = cur?.temChavePropria ? `Salvo: ${cur.dicaChave} — em branco mantém` : temChaveUsuario ? 'Em branco: usa a chave do seu assistente do mindmap' : 'sk-ant-…';
  return (
    <Modal title={projeto ? 'Configurar projeto' : 'Novo projeto'} onClose={onClose} busy={busy} wide>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); run(async () => { await save(); onClose(); }); }}>
        <div className="rm-cols">
          <label>Nome<AiField ai={ai} campo="projeto.nome" autoFocus maxLength={120} value={f.nome} onChange={set('nome')} placeholder="Ex.: Canal da clínica" /></label>
          <div className="rm-lbl">Categoria<CategorySelect ia={ai} value={f.categoria_id} onChange={set('categoria_id')} categorias={categorias} call={call} onChanged={onChanged} /></div>
        </div>
        <label>Descrição<AiField ai={ai} campo="projeto.descricao" multiline rows={3} maxLength={2000} value={f.descricao} onChange={set('descricao')} placeholder="Marca, produto, público… a IA usa isto como contexto" /></label>
        <fieldset>
          <legend>✦ IA deste projeto</legend>
          <label>Token da API (Anthropic)
            <input type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder={keyHint} />
            <small>Guardado criptografado no servidor; nunca volta ao navegador.</small>
          </label>
          <div className="rm-cols">
            <label>Modelo<select value={livre ? f.model : cur?.model || opcoes.modelo} disabled={!livre} onChange={e => set('model')(e.target.value)}>{opcoes.models.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
            <label>Raciocínio<select value={livre ? f.effort : cur?.effort || opcoes.effort} disabled={!livre} onChange={e => set('effort')(e.target.value)}>{opcoes.efforts.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          </div>
          {!livre && <p className="ai-trava">{cur?.temChave && 'Este projeto usa a chave do administrador. '}Para escolher o modelo e o raciocínio, informe o seu próprio token da API acima.</p>}
          <label>Prompt (instruções permanentes)
            <AiField ai={ai} campo="projeto.prompt" multiline rows={5} maxLength={opcoes.maxPrompt} value={f.prompt} onChange={set('prompt')} placeholder="Ex.: Fale como uma médica acolhedora. Nunca prometa cura. Termine sempre com uma pergunta." />
            <Conta n={f.prompt.length} max={opcoes.maxPrompt} />
          </label>
        </fieldset>
        <label>Design prompt (identidade visual das capas)
          <AiField ai={ai} campo="projeto.design_prompt" multiline rows={5} maxLength={opcoes.maxPrompt} value={f.design_prompt} onChange={set('design_prompt')} placeholder="Ex.: fundo escuro, vermelho #d92d3a como destaque, fonte grossa sem serifa, rosto à direita, estilo cinematográfico. Evite setas e emojis." />
          <small>Referência de estilo para “Gerar prompt”, dentro do roteiro: cores, tipo de letra, pessoas, luz e o que evitar. O texto em si não é copiado.</small>
          <Conta n={f.design_prompt.length} max={opcoes.maxPrompt} />
        </label>
        <div className="modal-actions">
          <span className={`msg ${msg?.ok ? 'good' : 'bad'}`}>{msg?.t}</span>
          {cur?.temChavePropria && <button type="button" disabled={busy} onClick={() => run(async () => { await save({ removerChave: true }); setMsg({ t: 'Token removido', ok: true }); })}>Remover token</button>}
          <button type="button" disabled={busy || !f.nome.trim()} onClick={test}>Salvar e testar</button>
          <button className="primary" disabled={busy || !f.nome.trim()}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}

// o que a IA dos campos (✦) precisa saber sobre um roteiro
export const itemAi = (call, projeto, f, categorias) => ({ call, extra: { projeto: projeto.id }, contexto: {
  'Título do roteiro': f.titulo, Categoria: categorias.find(c => c.id === f.categoria_id)?.nome, Formato: f.formato, Duração: f.duracao, 'Público-alvo': f.publico, Objetivo: f.objetivo, 'Tom de voz': f.tom,
  Especificações: f.briefing, Resumo: f.resumo, Roteiro: f.conteudo?.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' '),
} });

/* ---------- especificações do roteiro (no modal de criação e na página) ---------- */
export function Specs({ f, set, disabled, ai }) {
  return (
    <>
      <div className="rm-cols">
        <label>Formato<AiField ai={ai} campo="item.formato" list="rm-formatos" maxLength={80} value={f.formato} onChange={set('formato')} disabled={disabled} placeholder="Reels, YouTube, anúncio…" /></label>
        <label>Duração<AiField ai={ai} campo="item.duracao" maxLength={80} value={f.duracao} onChange={set('duracao')} disabled={disabled} placeholder="Ex.: 60 segundos" /></label>
        <label>Público-alvo<AiField ai={ai} campo="item.publico" maxLength={500} value={f.publico} onChange={set('publico')} disabled={disabled} placeholder="Para quem é?" /></label>
        <label>Objetivo<AiField ai={ai} campo="item.objetivo" maxLength={500} value={f.objetivo} onChange={set('objetivo')} disabled={disabled} placeholder="O que a pessoa deve fazer ou sentir?" /></label>
      </div>
      <label>Tom de voz<AiField ai={ai} campo="item.tom" maxLength={200} value={f.tom} onChange={set('tom')} disabled={disabled} placeholder="Ex.: direto, bem-humorado, didático" /></label>
      <label>Especificações<AiField ai={ai} campo="item.briefing" multiline rows={5} maxLength={10000} value={f.briefing} onChange={set('briefing')} disabled={disabled} placeholder="Conte o que o roteiro precisa ter: assunto, oferta, pontos obrigatórios, referências, o que evitar…" /></label>
      <datalist id="rm-formatos">{FORMATOS.map(x => <option key={x} value={x} />)}</datalist>
    </>
  );
}

export function ItemModal({ data, projeto, categorias, call, onChanged, onCreated, onClose }) {
  const [f, setF] = useState({ titulo: '', data: data || null, categoria_id: projeto.categoria_id ?? null, formato: '', duracao: '', publico: '', objetivo: '', tom: '', briefing: '' });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => v => setF(x => ({ ...x, [k]: v }));
  const create = async gerar => {
    setBusy(true); setErr('');
    try {
      const i = await call(`/api/roadmap/projetos/${projeto.id}/itens`, 'POST', { ...f, categoria_id: categorias.some(c => c.id === f.categoria_id) ? f.categoria_id : null });
      await onCreated(i, gerar); onClose();
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const ai = itemAi(call, projeto, f, categorias);
  const vazio = !f.titulo.trim() && !f.briefing.trim();
  return (
    <Modal title={`Novo roadmap em “${projeto.nome}”${data ? ` · ${data.split('-').reverse().join('/')}` : ''}`} onClose={onClose} busy={busy} wide>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); if (!vazio) create(true); }}>
        <div className="rm-cols">
          <label>Título<AiField ai={ai} campo="item.titulo" autoFocus maxLength={200} value={f.titulo} onChange={set('titulo')} placeholder="Assunto do roteiro" /></label>
          <div className="rm-lbl">Categoria<CategorySelect ia={ai} value={f.categoria_id} onChange={set('categoria_id')} categorias={categorias} call={call} onChanged={onChanged} semNova={projeto.papel !== 'owner'} /></div>
        </div>
        <Specs f={f} set={set} ai={ai} />
        <div className="modal-actions">
          <span className="msg bad">{err}</span>
          <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="button" disabled={busy} onClick={() => create(false)}>Criar em branco</button>
          <button className="primary" disabled={busy || vazio} title={vazio ? 'Preencha o título ou as especificações' : undefined}>✦ Criar e gerar com IA</button>
        </div>
      </form>
    </Modal>
  );
}
