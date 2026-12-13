'use client';
// Modal de cadastro de qualquer nível: projeto, curso ou mentoria, categoria, módulo e aula. Microfone em todos os campos de texto e ✦ nos que a IA sabe escrever.
import { useEffect, useRef, useState } from 'react';
import { clean, fmtSize, htmlParaTexto, isEmptyHtml, textoParaHtml } from '@/lib/rich';
import { FORMATOS, IMAGENS, MAX, NIVEIS, NIVEIS_CURSO, PAPEIS, PROVEDORES, PROVEDORES_ATIVOS, TIPOS_CURSO, lerVideo, relogio, segundosDe, slugDe } from '@/lib/membros-core';
import { call } from '../api';
import { RICH_TOOLS } from '../ContentModal';
import RichText, { RICH_FULL } from '../RichText';
import { VoiceField } from '../Voice';
import AiField, { useProposta } from '../roadmap/AiField';
import { Modal } from '../roadmap/Modals';
import Capa from './Capa';
import Icone from './Icone';
import { arquivo } from './Pecas';
import { useMembros } from './Shell';
import { ACEITA, adicionar, cancelar, useEnvios } from './envios';
import { Envio, NaoFeche, Previa, situacaoDe, useBiblioteca } from './Videos';
import { criarVideo } from './video';

export const MAX_ARQ = 25 * 1024 * 1024, tagsTexto = l => (l?.length ? `#${l.join(' #')}` : '');
const FEM = { categoria: 1, aula: 1 }, MAX_ENVIO = 100 * 1024 * 1024, MAX_N = 20;
const BARRA = [...RICH_FULL.slice(0, -1), ['strikeThrough', 'Tachado', <s key="s">S</s>], ['pre', 'Bloco de código', <span key="pre">{'</>'}</span>], ['link', 'Link', '🔗'], RICH_TOOLS.at(-1)];
const ANEXOS = '.txt,.md,.markdown,.csv,.json,.html,.htm,.xml,.pdf,.xlsx,.xls,.ods,.docx,.doc,.odt,.rtf,audio/*';
const VAZIO = { titulo: '', slug: '', resumo: '', descricao: '', suporte: '', tipo: 'curso', formato: '3:4', instrutor: '', nivel: '', link_compra: '', ativo: 1, conteudo: '', hashtags: '', video_url: '', duracao: 0 };
const EXEMPLO = {
  projeto: ['Ex.: Academia da Clínica', 'O que reúne este projeto, em uma frase'], curso: ['Ex.: Formação em Atendimento', 'O que o aluno leva, em uma ou duas frases'],
  categoria: ['Ex.: Primeiros passos', 'O que há nesta linha de módulos'], modulo: ['Ex.: A primeira consulta', 'Aparece no banner, embaixo do título'], aula: ['Ex.: Como abrir a conversa', 'O que se aprende nesta aula'],
};

// p: { nivel, id?, pai?, area? (do projeto novo), formato?, onSalvo, onClose }
export default function ItemModal(p) {
  const { nivel, id } = p, [r, setR] = useState(id ? {} : { x: VAZIO }), nome = NIVEIS[nivel].nome;
  useEffect(() => { if (id) call(`/api/membros/itens/${nivel}/${id}`).then(x => setR({ x }), e => setR({ erro: e.message })); }, [nivel, id]);
  if (!r.x) return <Modal title={`Editar ${nome}`} onClose={p.onClose} wide className="mb-modal"><p className={r.erro ? 'warn' : 'ct-hint'} role={r.erro ? 'alert' : undefined}>{r.erro || 'Carregando…'}</p></Modal>;
  return <Formulario x={r.x} {...p} />;
}

function Formulario({ x, nivel, id, pai, area, formato, onSalvo, onClose }) {
  const [f, setF] = useState(() => ({ ...VAZIO, ...Object.fromEntries(Object.keys(VAZIO).filter(k => k in x).map(k => [k, x[k]])), hashtags: tagsTexto(x.hashtags) }));
  const [capas, setCapas] = useState({});   // undefined = como está · null = tirar · File = nova
  const [novos, setNovos] = useState([]), [fora, setFora] = useState(new Set()), [rev, setRev] = useState(0), [duracao, setDuracao] = useState(x.duracao ? relogio(x.duracao) : '');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sair, setSair] = useState(false), [subindo, setSubindo] = useState(false), mudou = useRef(false), fileIn = useRef(null);
  const set = k => v => { mudou.current = true; setF(o => ({ ...o, [k]: v })); };
  const n = NIVEIS[nivel], rico = nivel === 'modulo' || nivel === 'aula', [exTitulo, exResumo] = EXEMPLO[nivel], prop = nivel === 'modulo' ? formato || '3:4' : f.formato;
  const antigos = x.arquivos || [], total = antigos.length - fora.size + novos.length;
  // o assistente de IA lê e preenche este formulário. salvo: o valor já está no banco (a IA editou o item)
  const { formulario } = useMembros(), ponte = useRef();
  useEffect(() => {
    ponte.current = { valores: () => ({ ...f, duracao }), aplicar: (d, salvo) => {
      const { duracao: s, ...c } = d;
      if (Array.isArray(c.hashtags)) c.hashtags = tagsTexto(c.hashtags);
      if ('ativo' in c) c.ativo = c.ativo ? 1 : 0;
      if (!salvo) mudou.current = true;
      setF(o => ({ ...o, ...c })); if ('conteudo' in c) setRev(r => r + 1);
      if (s !== undefined || 'video_url' in c) setDuracao(typeof s === 'number' ? (s ? relogio(s) : '') : s || '');
    } };
  });
  useEffect(() => {
    const eu = formulario.current = { nivel, id, pai: pai ?? x.pai_id, valores: () => ponte.current.valores(), aplicar: (...a) => ponte.current.aplicar(...a) };
    return () => { if (formulario.current === eu) formulario.current = null; };
  }, [formulario, nivel, id, pai, x.pai_id]);
  const fechar = () => (mudou.current ? setSair(true) : onClose());

  const ai = { url: '/api/membros/sugerir', semPesquisa: true, call, extra: { nivel, pai: pai ?? x.pai_id },
    contexto: () => ({ 'Título': f.titulo, Resumo: f.resumo, 'Descrição': f.descricao, 'Conteúdo': htmlParaTexto(f.conteudo), Hashtags: f.hashtags, 'Instrutor(a)': f.instrutor, 'Nível do curso': f.nivel }) };
  const iaTexto = useProposta({ ai, campo: 'conteudo', valor: () => htmlParaTexto(f.conteudo), estado: f.conteudo, disabled: busy,
    aplicar: t => { set('conteudo')(clean(textoParaHtml(t))); setRev(r => r + 1); }, voltar: h => { set('conteudo')(h); setRev(r => r + 1); } });
  const campo = (k, rotulo, extra) => <label>{rotulo}<AiField ai={ai} campo={k} disabled={busy} maxLength={MAX[k]} value={f[k]} onChange={set(k)} {...extra} /></label>;
  const simples = (k, rotulo, extra, dica) => <label>{rotulo}<VoiceField disabled={busy} value={f[k]} onChange={set(k)} {...extra} />{dica && <small>{dica}</small>}</label>;
  const escolha = (k, rotulo, opcoes, dica) => <label>{rotulo}<select value={f[k]} disabled={busy} onChange={e => set(k)(e.target.value)}>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>{dica && <small>{dica}</small>}</label>;

  const addFiles = lista => {
    const erros = [], ok = []; let q = total, soma = novos.reduce((s, a) => s + a.size, 0);
    for (const a of lista) {
      if (q >= MAX_N) { erros.push(`Cada aula aceita no máximo ${MAX_N} anexos.`); break; }
      if (!a.size) erros.push(`“${a.name}” está vazio.`); else if (a.size > MAX_ARQ) erros.push(`“${a.name}” passa de 25 MB.`); else if (soma + a.size > MAX_ENVIO) erros.push(`“${a.name}” não entrou: envie no máximo 100 MB por vez.`);
      else { ok.push(a); q++; soma += a.size; }
    }
    if (ok.length) mudou.current = true;
    setNovos(o => [...o, ...ok]); setErr(erros.join(' '));
  };
  const trocarCapa = (k, v) => { mudou.current = true; setErr(''); if (v?.size > MAX_ARQ) return setErr(`“${v.name}” passa de 25 MB.`); setCapas(c => ({ ...c, [k]: v })); };

  const salvar = async () => {
    setErr('');
    const temVideo = nivel === 'aula' && f.video_url.trim(), seg = temVideo ? segundosDe(duracao) : 0;
    if (temVideo && lerVideo(f.video_url) && !seg) return setErr('Informe a duração do vídeo em minutos e segundos (ex.: 12:30). Os 80% são contados sobre ela.');
    setBusy(true);
    try {
      const fd = new FormData(), html = clean(f.conteudo), { slug, ...resto } = f;
      fd.append('dados', JSON.stringify({ ...resto, conteudo: isEmptyHtml(html) ? '' : html, duracao: seg || 0, ...(id ? { slug } : { pai, area, slug }), remover: [...fora], tirar: Object.keys(capas).filter(k => capas[k] === null) }));
      for (const k of PAPEIS[nivel]) if (capas[k]) fd.append(k, capas[k], capas[k].name);
      novos.forEach(a => fd.append('arquivos', a, a.name));
      onSalvo(await call(`/api/membros/itens/${nivel}${id ? `/${id}` : ''}`, id ? 'PATCH' : 'POST', fd));
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <Modal title={`${id ? 'Editar' : FEM[nivel] ? 'Nova' : 'Novo'} ${n.nome}`} onClose={fechar} busy={busy} wide className="mb-modal">
      {/* sem <form>: Enter num campo não salva */}
      <div className="rm-form mb-form" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); if (nivel === 'aula') addFiles([...e.dataTransfer.files]); } }}>
        {nivel === 'curso' && <div className="mb-tipo" role="group" aria-label="Tipo">{Object.entries(TIPOS_CURSO).map(([k, t]) => <button key={k} type="button" disabled={busy} aria-pressed={f.tipo === k} onClick={() => set('tipo')(k)}>{t}</button>)}</div>}
        {campo('titulo', 'Título', { autoFocus: !id, placeholder: exTitulo })}
        {campo('resumo', 'Resumo', { multiline: true, rows: 2, placeholder: exResumo })}
        {campo('descricao', 'Descrição', { multiline: true, rows: 4, placeholder: 'Apresente com mais detalhes: do que trata e para quem é' })}

        {nivel === 'aula' && <VideoField url={f.video_url} onUrl={v => { set('video_url')(v); setDuracao(''); }} duracao={duracao} onDuracao={v => { mudou.current = true; setDuracao(v); }} disabled={busy} modulo={pai ?? x.pai_id} onSubindo={setSubindo} />}
        {rico && <div className="rm-lbl">Conteúdo<RichText html={f.conteudo} rev={rev} action={iaTexto.botao} locked={busy} tools={BARRA} label="Conteúdo" placeholder="Texto de apoio, passo a passo, links…" onChange={v => { iaTexto.mexeu(); set('conteudo')(v); }} />{iaTexto.painel}</div>}
        {(rico || nivel === 'curso') && campo('hashtags', <span>Hashtags <small>separe com espaço, até {MAX.hashtags}</small></span>, { maxLength: 500, placeholder: '#atendimento #roteiro' })}

        {(nivel === 'curso' || nivel === 'categoria') && escolha('formato', nivel === 'categoria' ? 'Formato das capas desta categoria' : 'Formato da capa', FORMATOS.map(v => [v, v === '3:4' ? '3:4 (retrato)' : '9:16 (vertical, como stories)']), nivel === 'categoria' && 'Vale para a capa da categoria e de todos os módulos dela, para a linha ficar alinhada.')}
        {PAPEIS[nivel].length > 0 && <div className="mb-capas">
          <Capa titulo={nivel === 'modulo' ? 'Capa do módulo' : nivel === 'curso' ? 'Capa do curso ou mentoria' : 'Capa da categoria'} dica={`Em pé, ${prop}. Ideal: ${prop === '9:16' ? '1080 × 1920' : '1080 × 1440'} px.`} prop={prop} salva={x.capa} nova={capas.capa} disabled={busy} onChange={v => trocarCapa('capa', v)} />
          {PAPEIS[nivel].filter(k => k !== 'capa').map(k => { const [t, p, px, uso] = IMAGENS[k]; return <Capa key={k} titulo={t} dica={`${nivel === 'modulo' ? 'Deitada, para o banner do topo e o player' : uso}. Ideal: ${px} px.`} prop={p} salva={x[k]} nova={capas[k]} disabled={busy} onChange={v => trocarCapa(k, v)} />; })}
        </div>}
        {nivel === 'curso' && <>
          <div className="rm-cols">{simples('instrutor', 'Instrutor(a)', { maxLength: MAX.instrutor, placeholder: 'Quem ensina' })}{escolha('nivel', 'Nível', [['', 'Não informar'], ...NIVEIS_CURSO.map(v => [v, v])])}</div>
          {x.link_compra && simples('link_compra', 'Link para conseguir o acesso (antigo)', { maxLength: MAX.link, inputMode: 'url', placeholder: 'https://…' }, 'Só vale enquanto este curso não tiver um produto à venda.')}
        </>}
        {nivel === 'projeto' && simples('suporte', 'Link de suporte', { maxLength: MAX.link, inputMode: 'url', placeholder: 'https://wa.me/55…' }, 'Aparece como um botão flutuante para os alunos. Deixe em branco para não mostrar.')}

        {nivel === 'aula' && <div className="rm-lbl">
          <span>Anexos <small>textos, Markdown, PDFs, planilhas, documentos e áudios · até 25 MB cada · {total}/{MAX_N} · arraste para cá</small></span>
          <div className="ct-files">
            {antigos.map(a => <span key={a.id} className={`ct-chip${fora.has(a.id) ? ' off' : ''}`} title={a.nome}><a href={arquivo(a.id)} target="_blank" rel="noopener noreferrer"><em>{a.nome}</em></a><small>{fmtSize(a.tamanho)}</small>
              <button type="button" title={fora.has(a.id) ? 'Manter' : 'Remover ao salvar'} disabled={busy} onClick={() => { mudou.current = true; setFora(s => { const c = new Set(s); if (!c.delete(a.id)) c.add(a.id); return c; }); }}>{fora.has(a.id) ? '↶' : '×'}</button></span>)}
            {novos.map((a, i) => <span key={a.name + i} className="ct-chip new" title={a.name}>⬆ <em>{a.name}</em><small>{fmtSize(a.size)}</small><button type="button" title="Remover" disabled={busy} onClick={() => setNovos(o => o.filter((_, j) => j !== i))}>×</button></span>)}
            <button type="button" className="ct-add" disabled={busy} onClick={() => fileIn.current.click()}>＋ Adicionar arquivos</button>
            <input ref={fileIn} type="file" multiple hidden accept={ANEXOS} onChange={e => { addFiles([...e.target.files]); e.target.value = ''; }} />
          </div>
        </div>}

        {simples('slug', 'Endereço', { maxLength: 80, placeholder: slugDe(f.titulo) || 'gerado-do-titulo' }, id ? 'Mudar o endereço faz os links já enviados deixarem de funcionar.' : `Última parte do link. Em branco, vem do título${f.slug ? `. Vai ficar: ${slugDe(f.slug)}` : ''}.`)}
        {(nivel === 'categoria' || nivel === 'modulo') && <label className="mb-ativo"><input type="checkbox" checked={!!f.ativo} disabled={busy} onChange={e => set('ativo')(e.target.checked ? 1 : 0)} /><span>Ativo<small>{nivel === 'categoria' ? 'Inativa, a categoria e os módulos dela ficam cinza, com cadeado.' : 'Inativo, o módulo fica cinza, com cadeado, e ninguém abre as aulas.'}</small></span></label>}
      </div>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions">
        {sair ? <><span className="msg bad">Sair sem salvar as alterações?</span><button type="button" autoFocus onClick={() => setSair(false)}>Continuar editando</button><button type="button" className="danger" onClick={onClose}>Descartar</button></>
          : <><button type="button" disabled={busy} onClick={fechar}>Cancelar</button><button type="button" className="primary" disabled={busy || subindo || !f.titulo.trim()} onClick={salvar}>{busy ? 'Salvando…' : subindo ? 'Preparando o vídeo…' : 'Salvar'}</button></>}
      </div>
    </Modal>
  );
}

// o vídeo da aula: enviar um arquivo, escolher da biblioteca ou colar um link do YouTube. onSubindo(true): o arquivo ainda não tem link, e salvar agora deixaria a aula sem ele
function VideoField({ url, onUrl, duracao, onDuracao, disabled, modulo, onSubindo }) {
  const { area, base } = useMembros(), { biblioteca, envios } = useBiblioteca(area.id), [chave, setChave] = useState(0), [erro, setErro] = useState(''), entrada = useRef(null);
  const envio = envios.find(x => x.k === chave), v = lerVideo(url), daBunny = v?.provedor === 'bunny', video = daBunny && biblioteca?.videos.find(x => x.link === url.trim()), prontos = (biblioteca?.videos || []).filter(x => ['pronto', 'processando'].includes(x.situacao));
  const usar = useRef(); useEffect(() => { usar.current = { url, duracao, onUrl, onDuracao, onSubindo }; });
  const link = envio?.link, medida = envio?.duracao || 0, semLink = !!envio && !link && envio.estado !== 'erro';
  useEffect(() => { if (link && usar.current.url !== link) { usar.current.onUrl(link); if (medida) usar.current.onDuracao(relogio(medida)); } }, [link, medida]);
  useEffect(() => { usar.current.onSubindo(semLink); }, [semLink]);
  // a duração certa chega com a conversão
  const certa = video?.duracao || 0; useEffect(() => { if (certa && relogio(certa) !== usar.current.duracao) usar.current.onDuracao(relogio(certa)); }, [certa]);
  const enviar = f => { setErro(''); const { chaves, recusados } = adicionar([f], { modulo }, { ja: true, base: `${base}?filtro=videos` }); if (recusados.length) setErro(recusados[0]); else setChave(chaves[0]); };
  const tirar = () => { setChave(0); onUrl(''); }, parar = async () => { const l = envio.link; setChave(0); await cancelar(chave); if (l && usar.current.url === l) usar.current.onUrl(''); };
  const subindo = envio && envio.estado !== 'feito';
  return (
    <div className="mb-videof">
      {biblioteca?.ligada && <div className="rm-lbl">Vídeo da aula
        <div className="mb-vescolha"><button type="button" className="mb-btn fino" disabled={disabled || subindo} onClick={() => entrada.current.click()}><Icone n="enviar" t={15} /> Enviar {url.trim() ? 'outro vídeo' : 'um vídeo'}</button>
          {prontos.length > 0 && <select aria-label="Escolher da biblioteca" disabled={disabled || subindo} value={video?.link || ''} onChange={e => { setChave(0); onUrl(e.target.value); }}><option value="">Escolher da biblioteca…</option>{[...prontos].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true })).map(x => <option key={x.id} value={x.link}>{x.titulo}{x.aulas.length ? ' · já em uso' : ''}</option>)}</select>}
          <input ref={entrada} type="file" hidden accept={ACEITA} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) enviar(f); }} /></div></div>}
      {erro && <p className="warn" role="alert">{erro}</p>}
      {subindo && <section className="mb-envios"><NaoFeche /><ul><Envio x={envio} onCancelar={parar} /></ul><small>Pode salvar a aula e continuar trabalhando: o envio segue sozinho.</small></section>}
      {daBunny ? (!subindo || (video && !video.duracao)) && <div className="mb-videof-l mb-vnosso">{video?.situacao === 'pronto' ? <div><Previa id={video.id} /></div> : <div className="mb-vmini grande"><Icone n="video" t={34} /></div>}
        <div><b>{video?.titulo || (biblioteca ? 'Vídeo da biblioteca' : 'Carregando…')}</b>{video && <small className={`mb-vsit ${video.situacao}`}>{situacaoDe(video)}{video.erro && `: ${video.erro}`}</small>}
          {video && !video.duracao && <label>Duração (min:s)<VoiceField disabled={disabled} maxLength={8} value={duracao} onChange={onDuracao} placeholder="12:30" /><small>Este formato não informa a duração antes de ser processado. Digite, ou espere ficar pronto.</small></label>}
          {!subindo && <button type="button" className="mb-btn fino" disabled={disabled} onClick={tirar}>Tirar da aula</button>}<small>Tirar da aula não apaga o vídeo: ele continua em Vídeos.</small></div></div>
        : !subindo && <Externo {...{ url, onUrl, duracao, onDuracao, disabled }} />}
    </div>
  );
}

// link do YouTube com prévia. A duração vem do próprio player; se ele não disser, o master digita
function Externo({ url, onUrl, duracao, onDuracao, disabled }) {
  const v = lerVideo(url), ok = v && PROVEDORES_ATIVOS.includes(v.provedor), caixa = useRef(null), [erro, setErro] = useState('');
  const dur = useRef(); useEffect(() => { dur.current = { duracao, onDuracao }; });
  const provedor = ok ? v.provedor : '', vid = ok ? v.id : '';
  useEffect(() => {
    if (!vid) return;
    setErro(''); let vezes = 0, t = 0;
    const p = criarVideo(provedor, caixa.current, { id: vid, tocar: false, onErro: setErro, onPronto: ler, onEstado: ler });
    // a duração só aparece depois que o player lê os dados do vídeo
    function ler() { clearTimeout(t); const s = Math.round(p.duracao()); if (s > 0) { if (!dur.current.duracao) dur.current.onDuracao(relogio(s)); } else if (++vezes < 20) t = setTimeout(ler, 500); }
    return () => { clearTimeout(t); p.destruir(); };
  }, [provedor, vid]);
  return (
    <>
      <label>Link do YouTube<VoiceField disabled={disabled} maxLength={MAX.link} inputMode="url" value={url} onChange={onUrl} placeholder="https://www.youtube.com/watch?v=…" />
        {url.trim() && !v && <small className="rm-cheio">Link não reconhecido. Cole o endereço de um vídeo do YouTube.</small>}
        {v && !ok && <small className="rm-cheio">Vídeos do {PROVEDORES[v.provedor]} ainda não são aceitos. Por enquanto, use o YouTube.</small>}
        {!url.trim() && <small>Opcional, no lugar do envio. Sem vídeo, a aula mostra só o conteúdo e os anexos. O vídeo pode ser “não listado”, mas não “privado”.</small>}</label>
      {ok && <div className="mb-videof-l"><div ref={caixa} className="mb-video" /><div>
        <label>Duração (min:s)<VoiceField disabled={disabled} maxLength={8} value={duracao} onChange={onDuracao} placeholder="12:30" /><small>{duracao ? 'O aluno precisa assistir 80% deste tempo.' : 'Lendo do vídeo… Se não aparecer, digite.'}</small></label>
        {erro && <p className="warn" role="alert">{erro}</p>}</div></div>}
    </>
  );
}
