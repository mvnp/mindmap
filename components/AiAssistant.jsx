'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { runAgent, repairHistory, StopError } from './ai/agent';
import { fileToImage } from './ai/screenshot';
import { VoiceField } from './Voice';

const MAX_DOCS = 5, MAX_DOC_BYTES = 200 * 1024, MAX_DOCS_TOTAL = 400 * 1024;
const MAX_BLOCK_FILE = 25 * 1024 * 1024, MAX_IMAGES = 3;
const MEDIA = /\.(pdf|mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|png|jpe?g|gif|webp|avif|bmp)$/i;   // binários que um bloco aceita
const OFFICE = /\.(xlsx|xls|ods|docx|doc|odt|rtf)$/i;   // a área de membros também aceita estes, como anexo de aula
const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1024).toFixed(1)} KB`);
// o nome identifica o anexo para a IA, então não pode repetir (toda imagem colada chega como "image.png")
function uniqueName(name, taken) {
  const clean = String(name || 'arquivo').replace(/["<>\r\n]/g, '_');
  const dot = clean.lastIndexOf('.'), base = dot > 0 ? clean.slice(0, dot) : clean, ext = dot > 0 ? clean.slice(dot) : '';
  let n = clean;
  for (let i = 2; taken.has(n); i++) n = `${base} (${i})${ext}`;
  taken.add(n);
  return n;
}
const SPEEDS = [
  { id: 'slow', nome: 'Lento', m: 1.5 },
  { id: 'normal', nome: 'Normal', m: 0.55 },
  { id: 'fast', nome: 'Rápido', m: 0.2 },
  { id: 'instant', nome: 'Instantâneo', m: 0 },
];
const jsonHeaders = { 'Content-Type': 'application/json' };
const imgBlock = s => ({ type: 'image', source: { type: 'base64', media_type: s.media_type, data: s.data } });
const asBlocks = c => (typeof c === 'string' ? [{ type: 'text', text: c }] : c);
const OMIT = { type: 'text', text: '[imagem omitida]' };
const heavy = b => b.type === 'image' || b.type === 'document';
const fmt = n => Number(n || 0).toLocaleString('pt-BR');
const usd = n => `US$ ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: n < 0.1 ? 4 : 2 })}`;
const when = t => { try { return new Date(String(t).replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return t; } };

// histórico guardado no navegador: sem imagens e sem blocos de raciocínio, e só o final da conversa
function sanitize(msgs) {
  const clean = c => (typeof c === 'string' ? c : c.filter(b => b.type !== 'thinking' && b.type !== 'redacted_thinking').map(b => (
    heavy(b) ? OMIT
      : b.type === 'tool_result' && Array.isArray(b.content) ? { ...b, content: b.content.map(x => (heavy(x) ? OMIT : x)) }
        : b)));
  return msgs.map(m => ({ role: m.role, content: clean(m.content) })).filter(m => (typeof m.content === 'string' ? m.content : m.content.length));
}
function trimHistory(msgs, max) {
  if (msgs.length <= max) return msgs;
  for (let i = msgs.length - max; i < msgs.length; i++) {
    const m = msgs[i];
    if (m.role === 'user' && !(Array.isArray(m.content) && m.content.some(b => b.type === 'tool_result'))) return msgs.slice(i);
  }
  return msgs;
}

/* ---------- setup: chave da API, modelo, raciocínio e prompt ---------- */
function Setup({ settings, onClose, onSaved }) {
  const [key, setKey] = useState('');
  const [model, setModel] = useState(settings.model);
  const [effort, setEffort] = useState(settings.effort);
  const [prompt, setPrompt] = useState(settings.prompt || '');
  const [msg, setMsg] = useState(null);   // { t, ok }
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState(null);
  useEffect(() => { fetch('/api/ai/usage').then(r => r.json()).then(setUsage).catch(() => {}); }, []);

  // modelo e raciocínio: só o master ou quem usa chave própria (a digitada agora já destrava, e o servidor confere ao salvar)
  const livre = settings.podeModelo || !!key.trim();
  const save = async extra => {
    const r = await fetch('/api/ai/settings', { method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ apiKey: key, ...(livre && !extra?.removerChave && { model, effort }), prompt, ...extra }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Falha ao salvar');
    setKey(''); setModel(d.model); setEffort(d.effort); onSaved(d); return d;
  };
  const run = async fn => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ t: e.message, ok: false }); } setBusy(false); };

  return (
    <div className="modal-bg ui" onPointerDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal ai-setup">
        <h3>⚙ Setup do assistente de IA</h3>
        <label className="ai-f">Chave da API (API key) da Anthropic
          <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)}
            placeholder={settings.temChave ? `Salva: ${settings.dicaChave} — deixe em branco para manter` : 'sk-ant-…'} />
          <small>Guardada criptografada no servidor e usada só por você. Nunca volta ao navegador. Crie uma em console.anthropic.com.</small>
        </label>
        <div className="ai-row">
          <label className="ai-f">Modelo
            <select value={livre ? model : settings.model} disabled={!livre} onChange={e => setModel(e.target.value)}>{settings.models.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
          </label>
          <label className="ai-f">Raciocínio
            <select value={livre ? effort : settings.effort} disabled={!livre} onChange={e => setEffort(e.target.value)}>{settings.efforts.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
          </label>
        </div>
        {!livre && <p className="ai-trava">{settings.temChave && 'Você usa a chave do administrador. '}Para escolher o modelo e o raciocínio, cadastre a sua própria chave da API acima.</p>}
        <label className="ai-f">Prompt (instruções permanentes)
          <textarea value={prompt} maxLength={settings.maxPrompt} onChange={e => setPrompt(e.target.value)}
            placeholder={'Ex.: Escreva sempre em português do Brasil. Use no máximo 5 ramos principais. Prefira verbos no infinitivo.'} />
          <small>Entra no prompt de sistema de toda conversa, junto com as regras do mapa. {prompt.length}/{settings.maxPrompt}</small>
        </label>
        {usage && (
          <div className="ai-usage">
            <b>Consumo de tokens</b>
            <div className="ai-uh"><span>Últimas 24 h</span><span>{fmt(usage.h24.prompts)} prompts · entrada {fmt(usage.h24.input)} · saída {fmt(usage.h24.output)} · ~{usd(usage.h24.cost)}</span></div>
            <div className="ai-uh"><span>Últimos 30 dias</span><span>{fmt(usage.d30.prompts)} prompts · entrada {fmt(usage.d30.input)} · saída {fmt(usage.d30.output)} · ~{usd(usage.d30.cost)}</span></div>
            {usage.ultimos.length > 0 && (
              <div className="ai-ut">
                {usage.ultimos.map(u => (
                  <div key={u.id} title={`${u.prompt}

Chamadas: ${u.calls} · ações: ${u.tool_calls} · cache lido: ${fmt(u.cache_read_tokens)} · ${u.status}`}>
                    <span className="ai-up">{u.prompt || '—'}</span>
                    <span>{fmt(u.input_tokens)} → {fmt(u.output_tokens)}</span>
                    <small>{when(u.created_at)}</small>
                  </div>
                ))}
              </div>
            )}
            <small>Entrada inclui o que veio do cache. O valor em dólar é uma estimativa; vale a cobrança da sua conta Anthropic.</small>
          </div>
        )}
        <div className="modal-actions">
          <span className="msg" style={msg ? { color: msg.ok ? '#1d7a4f' : '#b3402a' } : undefined}>{msg?.t}</span>
          {settings.temChave && <button disabled={busy} onClick={() => run(async () => { await save({ removerChave: true, apiKey: '' }); setMsg({ t: 'Chave removida', ok: true }); })}>Remover chave</button>}
          <button disabled={busy} onClick={() => run(async () => {
            await save();
            const d = await (await fetch('/api/ai/test', { method: 'POST' })).json();
            setMsg(d.ok ? { t: `Conectado ✓ (${d.modelo})`, ok: true } : { t: d.error || 'Falha na conexão', ok: false });
          })}>Salvar e testar</button>
          <button className="primary" disabled={busy} onClick={() => run(async () => { await save(); onClose(); })}>Salvar</button>
          <button disabled={busy} onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// caixa de texto do chat: com microfone no Roadmap
const ChatBox = ({ voice, onChange, ...p }) => (voice ? <VoiceField multiline onChange={onChange} {...p} /> : <textarea onChange={e => onChange(e.target.value)} {...p} />);

/* ---------- chat ---------- */
const TEXTOS = {
  map: {
    nome: 'Assistente IA', caixa: 'Peça algo ao mapa… (Enter envia · Shift+Enter quebra linha · cole imagens)', soArquivos: 'Monte o mapa mental a partir do conteúdo dos arquivos anexados.', destino: 'colocado em um bloco', desfeitos: 'bloco', desfazer: 'Desfazer conteúdo',
    dicaDesfazer: 'Restaura título, descrição, palavras-chave, texto e arquivos que a IA alterou neste pedido (os blocos do mapa se desfazem com Ctrl+Z)',
    avisoDesfeito: '(O usuário desfez as alterações de conteúdo do pedido anterior: título, descrição, palavras-chave, texto e arquivos voltaram ao que eram.)',
    ola: <p><b>Peça e eu monto o mapa na sua frente.</b> Eu vejo o mapa, a seleção e (se ativado) o print da tela, e também escrevo o conteúdo dos blocos e cuido dos arquivos.</p>,
    ideias: ['Monte um mapa mental sobre planejamento de marketing para uma clínica', 'Expanda o bloco selecionado em 5 subtópicos', 'Escreva o conteúdo do bloco selecionado, com título, descrição e palavras-chave', 'Organize o mapa e enquadre tudo na tela'],
  },
  db: {
    nome: 'Assistente do banco', caixa: 'Passe uma missão ao banco… (Enter envia · Shift+Enter quebra linha)', soArquivos: 'Use o conteúdo dos arquivos anexados para executar a missão.',
    ola: <p><b>Passe a missão e eu executo no banco, na sua frente.</b> Eu conheço todas as tabelas e colunas, abro a tabela e destaco as linhas. Cada missão pode ser desfeita.</p>,
    ideias: ['Crie 5 usuários não master', 'Quantos projetos cada usuário tem?', 'Mostre os convites pendentes'],
  },
  roadmap: {
    nome: 'IA do Roadmap', botao: 'IA Roadmap', caixa: 'Peça algo ao roteiro… (Enter envia · Shift+Enter quebra linha)', soArquivos: 'Use os arquivos anexados no roteiro.', destino: 'anexado ao roadmap', desfeitos: 'roadmap', desfazer: 'Desfazer',
    dicaDesfazer: 'Volta os textos e as notas que a IA alterou neste pedido (arquivos, links e diretivas não)',
    avisoDesfeito: '(O usuário desfez as suas alterações do pedido anterior: os campos, o texto e as notas voltaram ao que eram.)',
    ola: <p><b>Diga o que você quer e eu opero o roteiro na sua frente.</b> Eu crio, avalio em cada diretiva, proponho e altero qualquer parte. Você pode digitar ou falar.</p>,
    ideias: ['Crie um roteiro de 60 segundos para Reels sobre…', 'Crie um roteiro para uma aula no YouTube', 'Proponha 3 ganchos diferentes para este roteiro', 'Avalie este roteiro em todas as diretivas', 'Melhore o que está com a nota mais baixa'],
  },
  landing: {
    nome: 'IA da página', botao: 'IA', caixa: 'Peça algo à página… (Enter envia · Shift+Enter quebra linha)', soArquivos: 'Use os arquivos anexados na página.', destino: 'anexado à página', desfeitos: 'página', desfazer: 'Desfazer',
    dicaDesfazer: 'Volta o conteúdo, o estilo, as notas e os dados que a IA alterou neste pedido (arquivos e requisitos não)',
    avisoDesfeito: '(O usuário desfez as suas alterações do pedido anterior: as seções, o estilo, as notas e os dados voltaram ao que eram.)',
    ola: <p><b>Diga o que você quer e eu construo a página na sua frente.</b> Eu escrevo cada seção, mudo o estilo, avalio nos requisitos e altero só o que você pedir. Você pode digitar ou falar.</p>,
    ideias: ['Construa a página completa com as seções escolhidas', 'Troque as cores para…', 'Reescreva a headline com 3 opções para eu escolher', 'Avalie a página em todos os requisitos', 'Melhore o que está com a nota mais baixa'],
  },
  membros: {
    nome: 'Assistente de cursos', caixa: 'Peça em massa: crie, edite, clone… (Enter envia · Shift+Enter quebra linha)', soArquivos: 'Monte a estrutura do curso a partir dos arquivos anexados.', destino: 'anexado a uma aula', desfazer: 'Desfazer',
    dicaDesfazer: 'Volta o que a IA criou, editou, clonou e organizou neste pedido (exclusões e arquivos não)',
    avisoDesfeito: '(O usuário desfez as suas alterações do pedido anterior: o que foi criado saiu e o que foi editado voltou ao que era.)',
    ola: <p><b>Diga o que você quer e eu faço em massa.</b> Eu crio projetos, cursos, categorias, módulos e aulas de uma vez, e também edito, clono, organizo e excluo. Você pode digitar ou falar.</p>,
    ideias: ['Crie um curso completo sobre… com 4 categorias, 3 módulos em cada e 5 aulas por módulo', 'Preencha os resumos, as descrições e as hashtags que faltam neste curso', 'Crie uma aula para cada um destes vídeos do YouTube:', 'Clone este curso e adapte os textos para…', 'Deixe inativos todos os módulos sem aulas'],
  },
};
// scope: 'landing' (landing pages: como o roadmap, com `roadmap.projeto` = id da página) | 'map' (mapa) | 'db' (banco, master) | 'membros' (gestão dos cursos, master) | 'roadmap' (gerador de roteiros, em vermelho: chave, modelo e prompt vêm do projeto)
// roadmap: { projeto: id, vendo: { tipo, nome, limpar?() } (o que está aberto e vai junto do pedido), temChave, onSetup(), onBusy(bool), sendRef } · sendRef.current(texto) envia um pedido pelos botões da tela
// api: ref para { readOnly, context(), screenshot(full), exec(name,input,rt), begin(), end(), reset() } (fornecido pelo MindMap)
export default function AiAssistant({ api, storageKey, panelOpen, onExpandedChange, scope = 'map', roadmap = null, onBusy }) {
  const isDb = scope === 'db';                       // chat do banco de dados (master): mesmas regras, ferramentas e tela diferentes
  const isLp = scope === 'landing', isRm = scope === 'roadmap' || isLp;   // as duas têm chave, modelo e prompt próprios, fora do Setup do assistente
  const isMb = scope === 'membros', isMap = scope === 'map', txt = TEXTOS[scope];
  const K = isMb ? 'mm:ai:mb:' : isDb ? 'mm:ai:db:' : isLp ? 'mm:ai:lp:' : isRm ? 'mm:ai:rm:' : 'mm:ai:';
  const theme = isRm ? ' rm' : isMb ? ' mb' : '';
  const [undoable, setUndoable] = useState(false);   // o pedido atual alterou o banco (ou o conteúdo de blocos) e ainda pode ser desfeito
  const [open, setOpen] = useState(false);           // aberto/fechado fica no sessionStorage: sobrevive ao recarregar, por aba
  const [loaded, setLoaded] = useState(false);       // só grava depois de ler: senão os valores iniciais apagam o que estava guardado
  const [wide, setWide] = useState(() => { try { return localStorage.getItem('mm:ai:wide') === '1'; } catch { return false; } });
  const toggleWide = () => setWide(w => { const v = !w; try { localStorage.setItem('mm:ai:wide', v ? '1' : '0'); } catch {} return v; });
  const [userSettings, setSettings] = useState(null);
  const settings = isRm ? { temChave: roadmap.temChave } : userSettings;
  const [setup, setUserSetup] = useState(false);
  const setSetup = v => (isRm ? v && roadmap.onSetup() : setUserSetup(v));
  const [log, setLog] = useState([]);
  const [input, setInput] = useState('');
  const [atts, setAtts] = useState([]);
  const [docs, setDocs] = useState([]);      // arquivos de texto anexados: { name, text, size, file }
  const [bins, setBins] = useState([]);      // anexos que a IA não lê, só coloca em blocos: { name, size, file }
  const attached = useRef(new Map());        // nome → File já enviado nesta conversa (para adicionar_arquivo)
  const [attMsg, setAttMsg] = useState('');
  const [autoShot, setAutoShot] = useState(true);
  const [speed, setSpeed] = useState('normal');
  const [status, setStatus] = useState('idle');     // idle | running | paused
  const [thinking, setThinking] = useState(false);
  const [interrupted, setInterrupted] = useState(false);

  const messages = useRef([]);
  const abortRef = useRef(null);
  const pausedRef = useRef(false), stoppedRef = useRef(false), waiters = useRef([]);
  const speedRef = useRef('normal'); speedRef.current = speed;
  const acts = useRef([]);
  const runRef = useRef({ id: null, prompt: '' });   // prompt em andamento (registro de consumo no servidor)
  const seq = useRef(1);
  const logEnd = useRef(null), fileIn = useRef(null);

  const push = useCallback(item => setLog(l => [...l, { id: seq.current++, ...item }].slice(-300)), []);
  const appendAi = useCallback(delta => setLog(l => {
    const last = l[l.length - 1];
    if (last && last.k === 'ai' && last.live) return [...l.slice(0, -1), { ...last, t: last.t + delta }];
    return [...l, { id: seq.current++, k: 'ai', live: true, t: delta }].slice(-300);
  }), []);
  const closeAi = useCallback(() => setLog(l => (l.length && l[l.length - 1].live ? [...l.slice(0, -1), { ...l[l.length - 1], live: false }] : l)), []);

  /* carregar preferências e conversa guardada */
  useEffect(() => {
    if (!isRm) fetch('/api/ai/settings').then(r => r.json()).then(setSettings).catch(() => {});
    try {
      setOpen(sessionStorage.getItem(K + 'open') === '1');
      setAutoShot(localStorage.getItem('mm:ai:shot') !== '0');
      const sp = localStorage.getItem('mm:ai:speed'); if (SPEEDS.some(s => s.id === sp)) setSpeed(sp);
      const d = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (d?.v === 1) { messages.current = sanitize(d.messages || []); repairHistory(messages.current); setLog(d.log || []); seq.current = (d.log?.at(-1)?.id || 0) + 1; }
    } catch {}
    setLoaded(true);
  }, [storageKey, K, isRm]);
  useEffect(() => { onExpandedChange?.(open, wide); }, [open, wide, onExpandedChange]);
  useEffect(() => { if (loaded) try { sessionStorage.setItem(K + 'open', open ? '1' : '0'); } catch {} }, [loaded, open, K]);
  useEffect(() => { if (loaded) try { localStorage.setItem('mm:ai:shot', autoShot ? '1' : '0'); localStorage.setItem('mm:ai:speed', speed); } catch {} }, [loaded, autoShot, speed]);
  // guarda a conversa (sem imagens) quando o chat fica parado
  useEffect(() => {
    if (!loaded || status !== 'idle') return;
    try {
      const saved = sanitize(trimHistory(messages.current, 40)); repairHistory(saved);   // nunca guarda um histórico que a API recusaria
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, messages: saved, log: log.slice(-100).map(({ img, ...r }) => ({ ...r, live: false })) }));
    } catch {}
  }, [loaded, log, status, storageKey]);
  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'end' }); }, [log, thinking, open]);

  /* pausar / parar / continuar */
  const releaseWaiters = () => { waiters.current.splice(0).forEach(r => r()); };
  const gate = async () => {
    while (pausedRef.current && !stoppedRef.current) await new Promise(r => waiters.current.push(r));
    if (stoppedRef.current) throw new StopError();
  };
  const pause = () => { pausedRef.current = true; setStatus('paused'); };
  const unpause = () => { pausedRef.current = false; setStatus('running'); releaseWaiters(); };
  const stop = () => { stoppedRef.current = true; pausedRef.current = false; abortRef.current?.abort(); releaseWaiters(); };

  /* enviar */
  const send = async (text, resume = false) => {
    if (status !== 'idle' || !api.current || api.current.readOnly) return;
    if (!settings?.temChave) { setSetup(true); return; }
    const t = text.trim() || (!resume && docs.length ? txt.soArquivos : '');
    if (!t && !resume) return;

    if (isMb) setStatus('running');
    // conteúdo da mensagem: print da tela + anexos + estado do mapa + o pedido
    const blocks = []; let shotUrl = null;
    if (autoShot && isMap) { try { const s = api.current.screenshot(false); blocks.push(imgBlock(s)); shotUrl = s.url; } catch (e) { console.error(e); } }
    for (const a of resume ? [] : atts) blocks.push({ type: 'text', text: `Imagem anexada: "${a.name}"` }, imgBlock(a));
    for (const d of resume ? [] : docs) blocks.push({ type: 'text', text: `<arquivo nome="${d.name}">\n${d.text}\n</arquivo>` });
    const pending = resume ? [] : [...atts, ...docs, ...bins];
    if (!isDb && pending.length) {
      for (const a of pending) attached.current.set(a.name, a.file);
      blocks.push({ type: 'text', text: `<anexos_do_chat>\n${pending.map(a => `- "${a.name}" (${kb(a.file.size)})`).join('\n')}\n</anexos_do_chat>` });
    }
    let tela; try { tela = isMb ? await api.current.context() : api.current.context(); } catch (e) { setStatus('idle'); return push({ k: 'err', t: e.message }); }   // na área de membros, o estado vem do servidor
    blocks.push({ type: 'text', text: isMap ? `<estado_do_mapa>\n${tela}\n</estado_do_mapa>` : `<estado_da_tela>\n${tela}\n</estado_da_tela>` });
    blocks.push({ type: 'text', text: resume
      ? `Continue de onde parou. O trabalho foi interrompido antes de terminar. Ações já executadas desde o meu pedido: ${acts.current.length ? acts.current.join(' | ') : 'nenhuma'}. ${isDb ? 'Confira o estado atual do banco (consultar).' : 'O estado atual está acima;'} Complete o que faltava do pedido original, sem refazer o que já existe.`
      : t });

    messages.current = trimHistory(messages.current, 160);
    const last = messages.current[messages.current.length - 1];
    if (last && last.role === 'user') last.content = [...asBlocks(last.content), ...blocks];
    else messages.current.push({ role: 'user', content: blocks });

    if (resume) push({ k: 'note', t: '▶ Retomando…' });
    else { acts.current = []; setUndoable(false); runRef.current = { id: crypto.randomUUID(), prompt: t }; push({ k: 'user', t, imgs: [shotUrl && { url: shotUrl, label: 'tela' }, ...atts.map(a => ({ url: a.url, label: 'anexo' }))].filter(Boolean), files: [...docs, ...bins].map(d => d.name) }); setInput(''); setAtts([]); setDocs([]); setBins([]); setAttMsg(''); api.current.begin(t); }

    stoppedRef.current = false; pausedRef.current = false;
    const ac = new AbortController(); abortRef.current = ac;
    setStatus('running'); setInterrupted(false); setThinking(false);

    const rt = { run: runRef.current.id, gate, attachments: attached.current, speed: () => SPEEDS.find(s => s.id === speedRef.current).m };
    const res = await runAgent({
      scope: isMap ? undefined : scope,
      messages: messages.current, signal: ac.signal, gate, run: { id: runRef.current.id, project: storageKey.replace(/^mm:ai:/, ''), prompt: runRef.current.prompt, [scope]: roadmap?.projeto },
      exec: (name, inp) => api.current.exec(name, inp, rt),
      onText: appendAi, onTextReset: closeAi, onThinking: setThinking,
      onAction: (label, r) => { if (r.undoable) setUndoable(true); acts.current.push(label); push({ k: 'act', t: label, err: !!r.isError }); },
      onNote: n => push({ k: 'note', t: n }),
    });
    closeAi(); setThinking(false); api.current.end();
    // informa ao servidor como o prompt terminou (o consumo de tokens já foi somado a cada chamada)
    fetch('/api/ai/run-end', { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ run: runRef.current.id, status: ({ done: 'concluido', stopped: 'parado', error: 'erro', max_steps: 'limite' })[res.status] || 'erro', error: res.error, tools: acts.current.length, project: storageKey.replace(/^mm:ai:/, ''), prompt: runRef.current.prompt }) }).catch(() => {});
    abortRef.current = null; pausedRef.current = false;
    setStatus('idle');
    if (res.status === 'stopped') { setInterrupted(true); push({ k: 'note', t: '■ Parado. Use ▶ Retomar para continuar de onde parou.' }); }
    else if (res.status === 'error') { setInterrupted(true); push({ k: 'err', t: res.error }); }
    else if (res.status === 'max_steps') { setInterrupted(true); push({ k: 'note', t: 'Cheguei ao limite de passos deste pedido. Use ▶ Retomar para continuar.' }); }
  };

  const undoContent = async () => {
    if (status !== 'idle') return;
    setStatus('running');
    try {
      const { restored, errors, cancelled } = await api.current.undoContent();
      if (errors.length) push({ k: 'err', t: `Não consegui desfazer tudo: ${errors.join('; ')}` });
      else if (!cancelled) setUndoable(false);
      if (restored) {
        push({ k: 'note', t: `↶ Conteúdo restaurado em ${restored} ${isMb ? 'itens' : `${txt.desfeitos}(s)`}.` });
        messages.current.push({ role: 'user', content: [{ type: 'text', text: txt.avisoDesfeito }] });
      }
    } catch { push({ k: 'err', t: 'Falha ao desfazer o conteúdo' }); }
    setStatus('idle');
  };

  const undoMission = async () => {
    if (status !== 'idle' || !runRef.current.id) return;
    try {
      const r = await fetch('/api/admin/ai/undo', { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ run: runRef.current.id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { push({ k: 'err', t: d.error || 'Não foi possível desfazer' }); return; }
      setUndoable(false); push({ k: 'note', t: `↶ Missão desfeita (${d.desfeitas} linha(s)).` });
      api.current?.afterUndo?.(d);
      messages.current.push({ role: 'user', content: [{ type: 'text', text: '(O usuário desfez a missão anterior: as alterações feitas por você foram revertidas no banco.)' }] });
    } catch { push({ k: 'err', t: 'Falha de conexão ao desfazer' }); }
  };

  const clearChat = () => {
    if (status !== 'idle') return;
    messages.current = []; acts.current = []; attached.current.clear(); setLog([]); setInterrupted(false); setUndoable(false); api.current?.reset();
    try { localStorage.removeItem(storageKey); } catch {}
  };

  // imagens vão como imagem; textos (qualquer extensão) vão como texto. No mapa, o arquivo original fica guardado para a IA
  // poder colocá-lo em um bloco, e PDFs, áudios e textos grandes demais para ler entram só para isso.
  const addFiles = async files => {
    const msgs = []; let room = MAX_DOCS - docs.length, total = docs.reduce((n, d) => n + d.size, 0), images = atts.length;
    const taken = new Set([...attached.current.keys(), ...[...atts, ...docs, ...bins].map(a => a.name)]);
    const keep = f => { const b = { name: uniqueName(f.name, taken), size: f.size, file: f }; setBins(x => [...x, b]); };
    for (const f of files) {
      if (!isDb && f.size > MAX_BLOCK_FILE) { msgs.push(`“${f.name}” passa de 25 MB.`); continue; }
      if (f.type.startsWith('image/') && images < MAX_IMAGES) {
        let img = null;
        try { img = await fileToImage(f); } catch {}
        if (img) { images++; const a = { ...img, name: uniqueName(f.name, taken), file: f }; setAtts(x => [...x, a]); continue; }
      }
      if (!isDb && (MEDIA.test(f.name) || (isMb && OFFICE.test(f.name)))) { if (f.size) keep(f); else msgs.push(`“${f.name}” está vazio.`); continue; }
      if (isDb && f.type.startsWith('image/')) continue;
      const tooBig = f.size > MAX_DOC_BYTES || total + f.size > MAX_DOCS_TOTAL || room <= 0;
      if (isDb && room <= 0) { msgs.push(`Máximo de ${MAX_DOCS} arquivos de texto por mensagem.`); break; }
      if (isDb && f.size > MAX_DOC_BYTES) { msgs.push(`“${f.name}” passa de ${MAX_DOC_BYTES / 1024} KB.`); continue; }
      if (isDb && tooBig) { msgs.push(`“${f.name}”: o total dos arquivos passaria de ${MAX_DOCS_TOTAL / 1024} KB.`); continue; }
      let text;
      try { text = await f.slice(0, tooBig ? 8192 : f.size).text(); } catch { msgs.push(`Não consegui ler “${f.name}”.`); continue; }
      if (text.includes('\u0000') || (!tooBig && (text.match(/�/g) || []).length > Math.max(3, text.length * 0.01))) {
        msgs.push(isDb ? `“${f.name}” não parece um arquivo de texto.` : `“${f.name}”: tipo não aceito (textos, imagens, PDFs ou áudios).`); continue;
      }
      if (!text.trim()) { msgs.push(`“${f.name}” está vazio.`); continue; }
      if (tooBig) { keep(f); msgs.push(`“${f.name}” é grande demais para a IA ler, mas pode ser ${txt.destino}.`); continue; }
      room--; total += f.size;
      const d = { name: uniqueName(f.name, taken), text, size: f.size, file: f };
      setDocs(x => [...x, d]);
    }
    setAttMsg(msgs.join(' '));
  };
  const onPaste = e => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  const onDrop = e => { const files = [...(e.dataTransfer?.files || [])]; if (files.length) { e.preventDefault(); addFiles(files); } };

  const running = status !== 'idle';
  const avisar = onBusy || roadmap?.onBusy, sendRef = roadmap?.sendRef;
  useEffect(() => { avisar?.(running); }, [running, avisar]);
  useEffect(() => { if (sendRef) sendRef.current = t => { setOpen(true); if (t) send(t); };   /* sem texto: só abre o chat */ });

  if (api.current?.readOnly) return null;
  const controls = (
    <>
      {status === 'running' && <button className="ai-b" title="Pausa o trabalho exatamente onde está" onClick={pause}>⏸ Pausar</button>}
      {status === 'paused' && <button className="ai-b go" title="Continua do ponto em que pausou" onClick={unpause}>▶ Continuar</button>}
      {running && <button className="ai-b stop" title="Para tudo e cancela a resposta em andamento (o que já foi feito fica)" onClick={stop}>■ Parar</button>}
      {!running && undoable && (isDb
        ? <button className="ai-b" title="Reverte tudo o que a IA alterou no banco neste pedido" onClick={undoMission}>↶ Desfazer missão</button>
        : <button className="ai-b" title={txt.dicaDesfazer} onClick={undoContent}>↶ {txt.desfazer}</button>)}
      {!running && interrupted && <button className="ai-b go" title="Continua o trabalho de onde parou" onClick={() => send('', true)}>▶ Retomar</button>}
    </>
  );

  return (
    <>
      {!open && (running
        ? <div className={`ai-pill ui${theme}${panelOpen ? ' po' : ''}`}>
            <button className="ai-pill-open" title="Abrir o chat" onClick={() => setOpen(true)}><span className={`ai-dot ${status}`} />{status === 'paused' ? 'IA pausada' : thinking ? 'IA pensando…' : 'IA trabalhando…'}</button>
            {controls}
          </div>
        : <button className={`ai-fab ui${theme}${panelOpen ? ' po' : ''}`} title="Assistente de IA" onClick={() => setOpen(true)}>✦ {txt.botao || 'IA'}{interrupted && <span className="ai-badge">!</span>}</button>)}

      {open && (
        <section className={`ai-dock ui${theme}${panelOpen ? ' po' : ''}${wide ? ' wide' : ''}`} onPointerDown={e => e.stopPropagation()} onDragOver={e => e.preventDefault()} onDrop={onDrop}>
          <header className="ai-head">
            <span className={`ai-dot ${status}`} />
            <b style={{ whiteSpace: 'nowrap' }}>{txt.nome}</b>
            <span className="ai-sp" />
            <button className="ai-ic" title={wide ? 'Recolher o chat' : 'Expandir o chat (+50% para a esquerda, +25% para cima)'} onClick={toggleWide}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {wide ? <path d="M9 2v5h5M7 14V9H2M14 2L9 7M2 14l5-5" /> : <path d="M9 7l5-5M10 2h4v4M7 9l-5 5M6 14H2v-4" />}
              </svg>
            </button>
            <button className="ai-ic" title="Limpar conversa" disabled={running || !log.length} onClick={clearChat}>🗑</button>
            <button className="ai-ic" title="Setup: chave da API, modelo e prompt" onClick={() => setSetup(true)}>⚙</button>
            <button className="ai-ic" title="Minimizar" onClick={() => setOpen(false)}>—</button>
          </header>

          <div className="ai-log">
            {!log.length && (
              <div className="ai-empty">
                {txt.ola}
                {!settings?.temChave && settings && <button className="ai-cta" onClick={() => setSetup(true)}>⚙ Cadastrar chave da API</button>}
                {txt.ideias.map(s => (
                  <button key={s} className="ai-chip" onClick={() => setInput(s)}>{s}</button>
                ))}
              </div>
            )}
            {log.map(m => (
              <div key={m.id} className={`ai-m ${m.k}${m.err ? ' bad' : ''}`}>
                {m.k === 'user' && m.imgs?.length > 0 && <div className="ai-imgs">{m.imgs.map((im, i) => <img key={i} src={im.url} alt={im.label} title={im.label} />)}</div>}
                {m.k === 'user' && m.files?.length > 0 && <div className="ai-files">{m.files.map((n, i) => <span key={i}>📄 {n}</span>)}</div>}
                {m.t}
              </div>
            ))}
            {(thinking || (isMb && status === 'running' && !log.at(-1)?.live)) && <div className="ai-m note">{thinking ? 'pensando…' : 'trabalhando…'}</div>}
            <div ref={logEnd} />
          </div>

          <div className="ai-foot">
            {roadmap?.vendo && <div className="ai-ctx" title={`A IA recebe junto com o pedido: ${roadmap.vendo.nome}`}><span>{roadmap.vendo.tipo}</span> <b>{roadmap.vendo.nome}</b>{roadmap.vendo.limpar && <button type="button" aria-label="Tirar o foco" title="Tirar o foco" disabled={running} onClick={roadmap.vendo.limpar}>×</button>}</div>}
            <div className="ai-ctl">
              {controls}
              <span className="ai-sp" />
              {!isRm && !isMb && <select className="ai-speed" title="Velocidade da animação do cursor" value={speed} onChange={e => setSpeed(e.target.value)}>
                {SPEEDS.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>}
              {isMap && <button className={`ai-ic${autoShot ? ' on' : ''}`} title={autoShot ? 'A IA recebe um print da tela a cada mensagem (clique para desligar)' : 'Enviar print da tela com cada mensagem (desligado)'} onClick={() => setAutoShot(v => !v)}>👁</button>}
              <button className="ai-ic" title={isDb ? 'Anexar imagem ou arquivo de texto (qualquer extensão) — também dá para colar ou soltar aqui' : 'Anexar textos, imagens, PDFs ou áudios — também dá para colar ou soltar aqui'} disabled={running} onClick={() => fileIn.current?.click()}>📎</button>
              <input ref={fileIn} type="file" multiple hidden onChange={e => { addFiles([...e.target.files]); e.target.value = ''; }} />
            </div>
            {docs.length > 0 && <div className="ai-docs">{docs.map((d, i) => <span key={i} title={`${d.name} · ${(d.size / 1024).toFixed(1)} KB`}>📄 <em>{d.name}</em><small>{(d.size / 1024).toFixed(1)} KB</small><button title="Remover" onClick={() => setDocs(x => x.filter((_, j) => j !== i))}>×</button></span>)}</div>}
            {bins.length > 0 && <div className="ai-docs">{bins.map((d, i) => <span key={d.name} title={`${d.name} · ${kb(d.size)}`}>📎 <em>{d.name}</em><small>{kb(d.size)}</small><button title="Remover" onClick={() => setBins(x => x.filter((_, j) => j !== i))}>×</button></span>)}</div>}
            {attMsg && <div className="ai-attmsg">{attMsg}</div>}
            {atts.length > 0 && <div className="ai-atts">{atts.map((a, i) => <span key={i}><img src={a.url} alt="" /><button title="Remover" onClick={() => setAtts(x => x.filter((_, j) => j !== i))}>×</button></span>)}</div>}
            <div className="ai-inrow">
              <ChatBox voice={isRm || isMb} rows={2} value={input} placeholder={running ? 'Trabalhando… use ■ Parar para interromper' : txt.caixa}
                onChange={setInput} onPaste={onPaste} disabled={running}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } e.stopPropagation(); }} />
              <div className="ai-side">
                <button className="ai-send" title="Enviar" disabled={running || (!input.trim() && !docs.length)} onClick={() => send(input)}>➤</button>
              </div>
            </div>
          </div>
        </section>
      )}

      {setup && userSettings && <Setup settings={userSettings} onClose={() => setSetup(false)} onSaved={setSettings} />}
    </>
  );
}
