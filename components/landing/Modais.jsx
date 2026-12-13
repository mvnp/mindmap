'use client';
// Modais das landing pages: cadastro da página, publicação e configuração da IA.
import { useRef, useState } from 'react';
import { fmtSize, TIPO_ICON } from '@/lib/rich';
import { BRIEFING, MAX_BRIEFING, SECOES, faltaNoBriefing, VSL_PADRAO, briefingCheio, linkCta, briefingTexto, SITUACOES, slugDe, tipoSecao, usaVideo, videoDe } from '@/lib/landing-core';
import { call } from '../api';
import AiField from '../roadmap/AiField';
import { Modal } from '../roadmap/Modals';
import EnvioModal from './Envio';

export const API = '/api/landing/paginas';
export const iaDe = contexto => ({ call, url: '/api/landing/sugerir', semPesquisa: true, contexto });
export const contextoDe = p => ({ 'Título da página': p.titulo, 'Descrição da página': p.descricao, 'Informações extras': p.resumo, Hashtags: p.hashtags, 'Briefing da página': briefingTexto(p.briefing), 'Prompt desta página': p.prompt, 'Design prompt desta página': p.design_prompt });
const Conta = ({ n, max }) => <small className={n >= max ? 'rm-cheio' : undefined}>{n}/{max}</small>;
export async function enviarArquivos(id, files) { const fd = new FormData(); for (const f of files) fd.append('arquivos', f); return call(`${API}/${id}/arquivos`, 'POST', fd); }

/* ---------- cadastro e edição ---------- */
// pagina vazia = nova · onSaved(página, gerar) · onPagina(página): os anexos mudam na hora, sem esperar o Salvar
export function PaginaModal({ pagina, config, maxPrompt, onSaved, onPagina, onClose }) {
  const [atual, setAtual] = useState(pagina);   // nova página cujos anexos falharam: ela já existe, e Salvar passa a editar
  const [f, setF] = useState(() => ({ titulo: '', descricao: '', resumo: '', hashtags: '', video: '', vsl: VSL_PADRAO, briefing: {}, prompt: '', design_prompt: '', ...(pagina && Object.fromEntries(['titulo', 'descricao', 'resumo', 'hashtags', 'video', 'vsl', 'briefing', 'prompt', 'design_prompt'].map(k => [k, pagina[k]]))), slug: pagina?.slug || '' }));
  const [secoes, setSecoes] = useState(() => {   // as do sistema e as criadas à mão, na ordem da página; marcada = aparece
    const tem = (pagina?.secoes || []).map(s => ({ k: s.id, id: s.id, tipo: s.tipo, nome: s.nome, on: s.ativo, cheia: !!s.html }));
    return [...tem, ...SECOES.filter(s => !tem.some(x => x.tipo === s.id || slugDe(x.nome) === slugDe(s.nome))).map(s => ({ k: s.id, tipo: s.id, nome: s.nome, on: !pagina && ['headline', 'beneficios', 'como-funciona', 'faq', 'formulario', 'cta'].includes(s.id) }))];
  });
  const [outra, setOutra] = useState(''), [novos, setNovos] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [brief, setBrief] = useState(false), [envio, setEnvio] = useState(false), arq = useRef(null);
  const set = k => v => setF(x => ({ ...x, [k]: v })), ai = iaDe({ ...contextoDe(f), 'Seções escolhidas': secoes.filter(s => s.on).map(s => s.nome).join(', ') });
  const tem = t => secoes.some(s => s.on && s.tipo === t), ctavsl = tem('vsl'), hvsl = f.vsl.hvsl && tem('headline'), video = f.video.trim(), videoRuim = !!video && !videoDe(video), setV = k => v => setF(x => ({ ...x, vsl: { ...x.vsl, [k]: v } }));
  // HVLS é a Headline com o vídeo ao lado: marcar liga também a Headline; tirar a Headline tira o vídeo dela
  const marcar = s => { if (s.tipo === 'headline' && s.on) setV('hvsl')(false); setSecoes(l => l.map(x => (x.k === s.k ? { ...x, on: !x.on } : x))); };
  const marcarHvsl = () => { setV('hvsl')(!hvsl); if (!hvsl) setSecoes(l => l.map(x => (x.tipo === 'headline' ? { ...x, on: true } : x))); };
  // link colado sem escolher onde: o padrão é a HVLS
  const mudarVideo = v => { if (!videoDe(f.video) && videoDe(v.trim()) && !ctavsl && !hvsl) marcarHvsl(); set('video')(v); };
  const linkRuim = ctavsl && f.vsl.botao && linkCta(f.vsl.link) === null, travado = videoRuim || linkRuim || (ctavsl && f.vsl.botao && !f.vsl.texto.trim());
  const semEscrever = pagina ? secoes.filter(s => s.on && !s.cheia && s.tipo !== 'vsl') : [];
  const incluir = () => { const nome = outra.trim(); if (!nome) return; setSecoes(l => [...l, { k: `n${Date.now()}`, nome, on: true }]); setOutra(''); };
  const lancar = async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const salvar = gerar => lancar(async () => {
    const corpo = { ...f, secoes: secoes.filter(s => s.on).map(({ id, tipo, nome }) => ({ id, tipo, nome })) };
    let p = await call(atual ? `${API}/${atual.id}` : API, atual ? 'PATCH' : 'POST', corpo);
    if (novos.length) { setAtual(p); setSecoes(l => [...p.secoes.map(s => ({ k: s.id, id: s.id, tipo: s.tipo, nome: s.nome, on: s.ativo })), ...l.filter(s => !s.on && !s.id)]); setF(x => ({ ...x, slug: p.slug })); p = await enviarArquivos(p.id, novos); setNovos([]); }
    await onSaved(p, gerar); onClose();
  });
  const escolher = e => { const l = [...e.target.files]; e.target.value = ''; setNovos(n => [...n, ...l]); };
  const tirar = a => lancar(async () => { const p = await call(`${API}/${atual.id}/arquivos/${a.id}`, 'DELETE'); setAtual(p); onPagina(p); });
  const vazio = !f.titulo.trim();
  const cheios = briefingCheio(f.briefing), falta = faltaNoBriefing(f.briefing);
  return (<>
    <Modal title={pagina ? 'Editar landing page' : 'Nova landing page'} onClose={onClose} busy={busy} wide>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); if (!vazio && !travado) salvar(false); }}>
        <label>Título<AiField ai={ai} campo="pagina.titulo" autoFocus maxLength={160} value={f.titulo} onChange={set('titulo')} placeholder="Ex.: Curso de fotografia para iniciantes" /><small>Aparece no Google e na aba do navegador.</small></label>
        <label>Descrição<AiField ai={ai} campo="pagina.descricao" multiline rows={2} maxLength={2000} value={f.descricao} onChange={set('descricao')} placeholder="Uma ou duas frases: aparece no Google e ao compartilhar o link" /></label>
        <div className="rm-lbl">Briefing<div><button type="button" className="rm-btn" disabled={busy} onClick={() => setBrief(true)}>{cheios ? `Ver briefing (${cheios} de ${BRIEFING.length})` : 'Preencher briefing'}</button></div><small>É o que mais pesa na criação: público, problema, oferta, provas, objeções e marca.</small></div>
        <label>Informações extras<AiField ai={ai} campo="pagina.resumo" multiline rows={4} maxLength={10000} value={f.resumo} onChange={set('resumo')} placeholder="O que não cabe no briefing: detalhes do produto, história, textos que você já tem, datas, avisos legais." /><small>Completa o briefing. Se os dois disserem coisas diferentes, vale o briefing.</small></label>
        <label>Hashtags<AiField ai={ai} campo="pagina.hashtags" maxLength={400} value={f.hashtags} onChange={set('hashtags')} placeholder="curso, fotografia, lançamento" /><small>Separe por vírgula. Servem para achar a página na lista.</small></label>
        <fieldset>
          <legend>Seções da página</legend>
          <div className="lp-checks">{secoes.flatMap(s => [<label key={s.k} title={tipoSecao(s.tipo)?.dica}><input type="checkbox" checked={s.on} onChange={() => marcar(s)} />{s.nome}</label>,
            s.tipo === 'headline' && <label key="hvsl" title="O texto da Headline à esquerda e o vídeo à direita, no lugar da imagem"><input type="checkbox" checked={hvsl} onChange={marcarHvsl} />HVLS</label>])}</div>
          <div className="rm-add"><input value={outra} maxLength={80} placeholder="Outra seção. Ex.: Bônus" aria-label="Nome de outra seção" onChange={e => setOutra(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); incluir(); } }} /><button type="button" disabled={!outra.trim()} onClick={incluir}>Incluir</button></div>
          {pagina && <small>Desmarcar só oculta a seção: o conteúdo fica guardado. A ordem você muda em “Seções”.</small>}
        </fieldset>
        <fieldset>
          <legend>Vídeo</legend>
          <label>Link do YouTube<input type="url" inputMode="url" spellCheck={false} maxLength={500} value={f.video} aria-invalid={videoRuim || undefined} onChange={e => mudarVideo(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
            {videoRuim ? <small className="rm-cheio">Este não parece ser o link de um vídeo do YouTube.</small>
              : <small>Público ou não listado. Na HVLS, ele fica à direita do texto da Headline; na CTAVSL, numa seção própria com botão.{video && !ctavsl && !hvsl && !usaVideo(pagina?.secoes || []) && <b> Marque HVLS ou CTAVSL para ele aparecer.</b>}{!video && (ctavsl || hvsl) && <b> Cole o link: sem ele, o vídeo não aparece na página.</b>}{ctavsl && hvsl && <b> Com as duas marcadas, o mesmo vídeo aparece duas vezes.</b>}</small>}</label>
          {(ctavsl || hvsl) && <label className="lp-linha"><input type="checkbox" checked={f.vsl.barra} onChange={e => setV('barra')(e.target.checked)} />Barra de avanço<small>Anda mais rápido no começo e só completa no fim do vídeo. Não mostra o tempo.</small></label>}
          {ctavsl && <label className="lp-linha"><input type="checkbox" checked={f.vsl.botao} onChange={e => setV('botao')(e.target.checked)} />Botão abaixo do vídeo</label>}
          {ctavsl && f.vsl.botao && <>
            <label>Texto do botão<input value={f.vsl.texto} maxLength={80} onChange={e => setV('texto')(e.target.value)} placeholder="Ex.: Quero começar agora" /></label>
            <label>Link do botão<input value={f.vsl.link} maxLength={1000} spellCheck={false} autoCapitalize="off" aria-invalid={linkRuim || undefined} onChange={e => setV('link')(e.target.value)} placeholder="Em branco, leva ao formulário da página" />{linkRuim && <small className="rm-cheio">Use um endereço https://, um link do WhatsApp ou uma seção, como #formulario.</small>}</label>
            <div className="lp-cores"><label>Cor do botão<input type="color" value={f.vsl.cor} onChange={e => setV('cor')(e.target.value)} /></label><label>Cor do texto<input type="color" value={f.vsl.cor_texto} onChange={e => setV('cor_texto')(e.target.value)} /></label><span className="lp-amostra" style={{ background: f.vsl.cor, color: f.vsl.cor_texto }}>{f.vsl.texto || 'Texto do botão'}</span></div>
            <label>Quando o botão ativa<select value={f.vsl.quando} onChange={e => setV('quando')(e.target.value)}><option value="ja">Imediatamente</option><option value="fim">Só no fim do vídeo (até lá, aparece apagado)</option></select></label>
          </>}
        </fieldset>
        <div className="rm-lbl">Anexos
          <div className="lp-arqs">
            {(atual?.arquivos || []).map(a => <span key={a.id} className="ct-chip">{TIPO_ICON[a.tipo]} <a href={`${API}/${atual.id}/arquivos/${a.id}`} target="_blank" rel="noopener noreferrer">{a.nome}</a> <small>{fmtSize(a.tamanho)}</small><button type="button" disabled={busy} title={`Excluir ${a.nome}`} aria-label={`Excluir ${a.nome}`} onClick={() => tirar(a)}>×</button></span>)}
            {novos.map((a, i) => <span key={`n${i}`} className="ct-chip">📎 {a.name} <small>{fmtSize(a.size)}</small><button type="button" disabled={busy} title={`Tirar ${a.name}`} aria-label={`Tirar ${a.name}`} onClick={() => setNovos(l => l.filter((_, j) => j !== i))}>×</button></span>)}
            <button type="button" className="rm-btn" disabled={busy} onClick={() => arq.current.click()}>＋ Anexar</button>
            <input ref={arq} type="file" multiple hidden onChange={escolher} />
          </div>
          <small>PDF, textos e imagens, até 25 MB cada. A IA usa tudo como material, e as imagens podem entrar na página. PDFs e textos nunca ficam públicos.</small>
        </div>
        <label>Endereço<span className="lp-end"><span>/landingpage/</span><input value={f.slug} maxLength={80} spellCheck={false} onChange={e => set('slug')(e.target.value)} onBlur={e => set('slug')(slugDe(e.target.value))} placeholder={slugDe(f.titulo) || 'meu-endereco'} /></span>
          {pagina && slugDe(f.slug) !== pagina.slug && pagina.situacao !== 'rascunho' && <small className="rm-cheio">Quem tem o link antigo deixa de abrir a página.</small>}</label>
        <details className="lp-mais" open={!!(f.prompt || f.design_prompt)}><summary>Prompt e design prompt só desta página</summary>
          <label>Prompt<AiField ai={ai} campo="pagina.prompt" multiline rows={4} maxLength={maxPrompt} value={f.prompt} onChange={set('prompt')} placeholder="Ex.: Fale com quem nunca usou uma câmera. Não cite concorrentes." /><Conta n={f.prompt.length} max={maxPrompt} /></label>
          <label>Design prompt<AiField ai={ai} campo="pagina.design_prompt" multiline rows={4} maxLength={maxPrompt} value={f.design_prompt} onChange={set('design_prompt')} placeholder="Ex.: fundo claro, verde #0f5132 como destaque, fonte Fraunces nos títulos, fotos grandes." /><Conta n={f.design_prompt.length} max={maxPrompt} /></label>
          <small>Somam-se aos gerais, de “⚙ Configurar IA”, e valem mais do que eles.</small>
        </details>
        {!pagina && falta.length > 0 && <p className="lp-falta" role="note">Para a IA acertar de primeira, preencha no briefing: <b>{falta.join(', ')}</b>. Dá para gerar assim mesmo.</p>}
        <div><button type="button" className="lp-ver" disabled={busy} onClick={() => setEnvio(true)}>Ver o que vai para a IA</button></div>
        <div className="modal-actions">
          <span className="msg bad" role="alert">{err}</span>
          <button type="button" disabled={busy} onClick={onClose}>Cancelar</button>
          <button disabled={busy || vazio || travado}>{busy ? 'Salvando…' : pagina ? 'Salvar' : 'Só criar'}</button>
          {!pagina && <button type="button" className="primary" disabled={busy || vazio || travado || !secoes.some(s => s.on)} onClick={() => salvar(true)}>✦ Criar e gerar com IA</button>}
          {semEscrever.length > 0 && <button type="button" className="primary" disabled={busy || vazio || travado} title={`A IA escreve: ${semEscrever.map(s => s.nome).join(', ')}`} onClick={() => salvar(true)}>✦ Salvar e escrever com IA</button>}
        </div>
      </form>
    </Modal>
    {envio && <EnvioModal f={f} pagina={atual} secoes={secoes} novos={novos} config={config} onClose={() => setEnvio(false)} />}
    {brief && <BriefingModal valor={f.briefing} contexto={f} rotulo="Concluir" dica="Fica guardado quando você salvar a página." onSalvar={set('briefing')} onClose={() => setBrief(false)} />}
  </>);
}

/* ---------- briefing ---------- */
// Aberto pelo cadastro (só devolve os campos) ou pela barra da página (grava). onSalvar(briefing, aplicar) · aplicar: texto do botão que também aciona a IA
export function BriefingModal({ valor, contexto, rotulo = 'Salvar', dica, aplicar, onSalvar, onClose }) {
  const [f, setF] = useState(valor || {}), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const mudou = BRIEFING.some(([k]) => (f[k] || '') !== (valor?.[k] || '')), cheios = briefingCheio(f);
  const fechar = () => { if (!mudou || window.confirm('Descartar o que você escreveu no briefing?')) onClose(); };
  const salvar = async ia => { setBusy(true); setErr(''); try { await onSalvar(f, ia); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  // cada campo vê os outros: o ✦ propõe com base no briefing inteiro
  const ai = iaDe({ 'Título da página': contexto.titulo, 'Informações extras': contexto.resumo, ...Object.fromEntries(BRIEFING.map(([k, nome]) => [nome, f[k]])) });
  return (
    <Modal title="Briefing da landing page" onClose={fechar} busy={busy} wide>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); salvar(false); }}>
        <p className="ct-hint">Responda o que souber: só o que for preenchido vai para a IA. {cheios} de {BRIEFING.length} preenchidos.</p>
        {BRIEFING.map(([k, nome, exemplo, linhas], i) => <label key={k}>{nome}<AiField ai={ai} campo={`briefing.${k}`} autoFocus={!i} multiline={linhas > 1} rows={linhas > 1 ? linhas : undefined} maxLength={MAX_BRIEFING} value={f[k] || ''} onChange={v => setF(x => ({ ...x, [k]: v }))} placeholder={exemplo} /></label>)}
        {dica && <small>{dica}</small>}
        <div className="modal-actions">
          <span className="msg bad" role="alert">{err}</span>
          <button type="button" disabled={busy} onClick={fechar}>Cancelar</button>
          <button className={aplicar ? undefined : 'primary'} disabled={busy}>{busy ? 'Salvando…' : rotulo}</button>
          {aplicar && <button type="button" className="primary" disabled={busy || !cheios} onClick={() => salvar(true)}>✦ {aplicar}</button>}
        </div>
      </form>
    </Modal>
  );
}

/* ---------- publicação ---------- */
const EXPLICA = { rascunho: 'Só você vê.', privada: 'Abre para quem tiver o link e a senha.', publica: 'Abre para qualquer pessoa e pode aparecer no Google.' };
export function PublicarModal({ pagina, onSaved, onClose }) {
  const [f, setF] = useState({ situacao: pagina.situacao, senha: '', dominio: pagina.dominio || '' }), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value })), vazias = pagina.secoes.filter(s => s.ativo && !s.html), noAr = f.situacao !== 'rascunho';
  const salvar = async e => { e.preventDefault(); setBusy(true); setErr(''); try { await onSaved(await call(`${API}/${pagina.id}`, 'PATCH', f)); onClose(); } catch (x) { setErr(x.message); setBusy(false); } };
  return (
    <Modal title="Publicação" onClose={onClose} busy={busy}>
      <form className="rm-form" onSubmit={salvar}>
        <div className="lp-sit" role="radiogroup" aria-label="Quem pode ver">{Object.entries(SITUACOES).map(([id, nome]) => <label key={id} className={f.situacao === id ? 'on' : ''}><input type="radio" name="situacao" value={id} checked={f.situacao === id} onChange={set('situacao')} /><span><b>{nome}</b><small>{EXPLICA[id]}</small></span></label>)}</div>
        {f.situacao === 'privada' && <label>Senha da página<input type="text" autoComplete="off" spellCheck={false} maxLength={128} value={f.senha} onChange={set('senha')} placeholder={pagina.temSenha ? 'Em branco: mantém a atual' : 'Mínimo de 6 caracteres'} />{pagina.temSenha && <small>Trocar a senha fecha a página para quem já tinha entrado.</small>}</label>}
        <label>Domínio próprio (opcional)<input type="text" spellCheck={false} autoCapitalize="off" value={f.dominio} onChange={set('dominio')} placeholder="minhamarca.com.br" />
          <small>Para funcionar, o domínio precisa apontar para este servidor, e o administrador precisa ativá-lo lá. Até isso ser feito, use o endereço /landingpage/{pagina.slug}.</small></label>
        {noAr && (pagina.marcadores.length > 0 || vazias.length > 0) && <div className="rm-stale" role="alert">
          {pagina.marcadores.length > 0 && <p>Falta preencher: {pagina.marcadores.slice(0, 8).join(' ')}{pagina.marcadores.length > 8 && ` e mais ${pagina.marcadores.length - 8}`}</p>}
          {vazias.length > 0 && <p>Seções vazias: {vazias.map(s => s.nome).join(', ')}</p>}</div>}
        <div className="modal-actions"><span className="msg bad" role="alert">{err}</span><button type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- IA da ferramenta ---------- */
const ORIGEM = { ferramenta: 'Usando a sua chave desta ferramenta.', assistente: 'Usando a chave do seu assistente do mindmap.', sistema: 'Usando a chave do sistema.' };
export function ConfigModal({ config, onSaved, onClose }) {
  const [c, setC] = useState(config), [f, setF] = useState({ model: config.model, effort: config.effort, prompt: config.prompt, design_prompt: config.design_prompt });
  const [apiKey, setApiKey] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const set = k => v => setF(x => ({ ...x, [k]: v })), livre = c.podeModelo || !!apiKey.trim(), ai = iaDe({ 'Prompt geral': f.prompt, 'Design prompt geral': f.design_prompt });
  const salvar = async extra => {
    const { model, effort, ...resto } = f, n = await call('/api/landing/config', 'PUT', { ...resto, ...(livre && !extra?.removerChave && { model, effort }), apiKey, ...extra });
    setC(n); setF(x => ({ ...x, model: n.model, effort: n.effort })); setApiKey(''); onSaved(n);
  };
  const run = async fn => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ t: e.message }); } setBusy(false); };
  return (
    <Modal title="Configurar IA das landing pages" onClose={onClose} busy={busy} wide>
      <form className="rm-form" onSubmit={e => { e.preventDefault(); run(async () => { await salvar(); onClose(); }); }}>
        <p className="ct-hint">Vale para todas as suas páginas. {ORIGEM[c.origem] || 'Nenhuma chave disponível: cadastre a sua para usar a IA.'}</p>
        <label>Chave da API (Anthropic)<input type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder={c.temChavePropria ? `Salva: ${c.dicaChave} — em branco mantém` : 'sk-ant-… (opcional)'} /><small>Guardada criptografada no servidor; nunca volta ao navegador.</small></label>
        <div className="rm-cols">
          <label>Modelo<select value={livre ? f.model : c.model} disabled={!livre} onChange={e => set('model')(e.target.value)}>{c.models.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          <label>Raciocínio<select value={livre ? f.effort : c.effort} disabled={!livre} onChange={e => set('effort')(e.target.value)}>{c.efforts.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
        </div>
        {!livre && <p className="ai-trava">Para escolher o modelo e o raciocínio, cadastre a sua própria chave da API acima.</p>}
        <label>Prompt geral<AiField ai={ai} campo="config.prompt" multiline rows={5} maxLength={c.maxPrompt} value={f.prompt} onChange={set('prompt')} placeholder="Ex.: Minha marca é a Aurora. Trate o leitor por “você”. Nunca prometa resultado garantido." /><Conta n={f.prompt.length} max={c.maxPrompt} /></label>
        <label>Design prompt geral<AiField ai={ai} campo="config.design_prompt" multiline rows={5} maxLength={c.maxPrompt} value={f.design_prompt} onChange={set('design_prompt')} placeholder="Ex.: azul-petróleo #0b4f5c e areia #f3ead9, títulos em Fraunces, cantos retos, muito espaço em branco. Evite degradês." /><Conta n={f.design_prompt.length} max={c.maxPrompt} /></label>
        <div className="modal-actions">
          <span className={`msg ${msg?.ok ? 'good' : 'bad'}`} role="status">{msg?.t}</span>
          {c.temChavePropria && <button type="button" disabled={busy} onClick={() => run(async () => { await salvar({ removerChave: true, apiKey: '' }); setMsg({ t: 'Chave removida', ok: true }); })}>Remover chave</button>}
          <button type="button" disabled={busy} onClick={() => run(async () => { await salvar(); const d = await call('/api/landing/config/testar', 'POST', {}); setMsg(d.ok ? { t: `Conectado ✓ (${d.modelo})`, ok: true } : { t: d.error }); })}>Salvar e testar</button>
          <button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}
