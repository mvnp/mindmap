'use client';
// Player das aulas. Antes do play, a capa; depois, o vídeo com os nossos controles numa barra logo abaixo
// (as regras do YouTube não permitem nada na frente da imagem). O player da Bunny já traz os dele, com qualidade e legendas. Conta só o que tocou com a aba à vista.
import { useCallback, useEffect, useRef, useState } from 'react';
import { MINIMO, PROVEDORES, relogio } from '@/lib/membros-core';
import Icone from './Icone';
import { arquivo } from './Pecas';
import { call } from '../api';
import { aoPausar } from './nativo';
import { useMembros } from './Shell';
import { useTelaCheia } from './telaCheia';
import { COM_CONTROLES, criarVideo } from './video';

const TICK = 500, ENVIO = 10000, VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2];

// iniciar: número que cresce a cada pedido de play vindo de fora · parte: 0 a 1 já assistido · onProgresso(resposta do servidor)
export default function Player({ aula, info, imagem, iniciar, parte, onProgresso }) {
  const [ligado, setLigado] = useState(false), [estado, setEstado] = useState('carregando'), [pronto, setPronto] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('');
  const [tempo, setTempo] = useState(aula.progresso.posicao), [duracao, setDuracao] = useState(aula.duracao), [vel, setVel] = useState(1), [mudo, setMudo] = useState(false), [legenda, setLegenda] = useState(false), [offline, setOffline] = useState(false);
  const quadro = useRef(null), caixa = useRef(null), video = useRef(null), arrastando = useRef(false);
  const trecho = useRef(null), fila = useRef([]), enviando = useRef(false), agora = useRef(aula.progresso.posicao), velRef = useRef(1);
  // no aplicativo: tela cheia. integrado: o player da Bunny conversa com a página, e os botões de cima podem sumir até o próximo toque
  const { app } = useMembros(), emPe = aula.video.formato === '9:16', { cheia: expandida, entrar, sair: encolher, preencher, setPreencher } = useTelaCheia(app, emPe);
  const [integrado, setIntegrado] = useState(false), [toque, setToque] = useState(0), [quieto, setQuieto] = useState(false);
  const tela = useRef({}); useEffect(() => { tela.current = { expandida, entrar, encolher, preencher, setPreencher }; });
  useEffect(() => { video.current?.quadro?.({ cheia: expandida, preencher }); }, [expandida, preencher, integrado]);
  useEffect(() => { setQuieto(false); if (!expandida || !integrado) return; const t = setTimeout(() => setQuieto(true), 3000); return () => clearTimeout(t); }, [expandida, integrado, toque, preencher]);
  const cb = useRef(onProgresso); useEffect(() => { cb.current = onProgresso; });

  // manda o que já tocou, um trecho por vez. Sem conexão, o trecho volta para a fila
  const enviar = useCallback(async (saindo = false) => {
    const t = trecho.current;
    if (t && t[1] - t[0] > 0.2) { const u = fila.current.at(-1); if (u && Math.abs(u[1] - t[0]) < 0.5) u[1] = t[1]; else fila.current.push([...t]); trecho.current = [t[1], t[1]]; }
    if (enviando.current && !saindo) return;
    enviando.current = true;
    while (fila.current.length) {
      const [de, ate] = fila.current.shift();
      try {
        const r = await fetch(`/api/membros/aulas/${aula.id}/progresso`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ de, ate, posicao: agora.current }), keepalive: true });
        if (r.status >= 500) throw new Error();
        if (r.ok) cb.current(await r.json());
        setOffline(false);
        if (!r.ok) break;   // perdeu o acesso ou a sessão: insistir não resolve
      } catch { fila.current.unshift([de, ate]); setOffline(true); break; }
    }
    enviando.current = false;
  }, [aula.id]);

  const tocar = useCallback(() => {
    setAviso(''); setErro('');
    if (video.current) return video.current.tocar();
    setPronto(false); setMudo(false); setLegenda(false); setVel(1); velRef.current = 1; setEstado('carregando'); setLigado(true);
  }, []);
  useEffect(() => { if (iniciar) tocar(); }, [iniciar, tocar]);

  useEffect(() => {
    if (!ligado) return;
    // quase no fim: recomeça
    const fim = aula.duracao && agora.current > aula.duracao - 5, inicio = fim ? 0 : agora.current;
    agora.current = inicio; setIntegrado(false);
    const v = criarVideo(aula.video.provedor, caixa.current, {
      id: aula.video.id, url: () => call(`/api/membros/aulas/${aula.id}/video`), inicio, app,
      onQuadro: m => {
        const t = tela.current;
        if (m.academy === 'pronto') setIntegrado(true);
        if (m.academy === 'cheia') { if (m.sim) t.entrar(); else t.encolher(); }
        if (m.academy === 'preencher' && t.expandida) t.setPreencher(!!m.sim);
        if (m.academy === 'toque') setToque(n => n + 1);
      },
      onPronto: () => { setPronto(true); setDuracao(v.duracao() || aula.duracao); if (document.hidden) v.pausar(); },
      onErro: m => { setErro(m); setLigado(false); },
      onEstado: e => {
        if (e === 'tocando' && document.hidden) return v.pausar();   // começou a tocar com a aba escondida
        setEstado(e); if (v.duracao()) setDuracao(v.duracao());
        if (e === 'tocando') { setAviso(''); trecho.current ??= [v.tempo(), v.tempo()]; return; }
        if (e === 'carregando') return;
        if (e === 'fim' && trecho.current) trecho.current[1] = Math.max(trecho.current[1], Math.min(v.duracao(), trecho.current[1] + 1));
        if (e === 'fim') agora.current = 0;
        enviar(); trecho.current = null;
        if (e === 'fim') { setTempo(0); if (document.fullscreenElement) document.exitFullscreen(); if (tela.current.expandida) tela.current.encolher(); setLigado(false); }   // volta à capa: sem as sugestões do YouTube
      },
    });
    video.current = v;
    let ultimo = performance.now();
    const tick = setInterval(() => {
      const t = v.tempo(), passou = (performance.now() - ultimo) / 1000; ultimo = performance.now();
      if (!trecho.current || document.hidden) return;
      agora.current = t; if (!arrastando.current) setTempo(t);
      const u = trecho.current[1];
      if (t >= u && t - u <= passou * velRef.current + 1) trecho.current[1] = t;
      else if (Math.abs(t - u) > 0.3) { enviar(); trecho.current = [t, t]; }   // pulou: o que ficou no meio não conta
    }, TICK);
    const envio = setInterval(() => enviar(), ENVIO);
    // saiu da aba ou minimizou: para o vídeo e a contagem. Ao voltar, quem dá o play é a pessoa
    const some = e => { if ((document.hidden || e === 'app') && trecho.current) { v.pausar(); enviar(true); trecho.current = null; setAviso(`O vídeo foi pausado porque você saiu ${app ? 'do aplicativo' : 'da aba'}.`); } };
    const sair = () => enviar(true);
    const solta = aoPausar(() => some('app'));
    document.addEventListener('visibilitychange', some); window.addEventListener('pagehide', sair);
    return () => {
      solta(); clearInterval(tick); clearInterval(envio); document.removeEventListener('visibilitychange', some); window.removeEventListener('pagehide', sair);
      enviar(true); trecho.current = null; video.current = null; v.destruir();
    };
  }, [ligado, aula, enviar, app]);

  const ir = s => { agora.current = s; setTempo(s); video.current?.ir(s); };
  const trocarVel = v => { velRef.current = v; setVel(v); video.current?.velocidade(v); };
  const cheia = () => (document.fullscreenElement ? document.exitFullscreen() : quadro.current.requestFullscreen?.()?.catch(() => {}));
  const tocando = estado === 'tocando' || estado === 'carregando', pct = Math.min(100, Math.floor(parte * 100));
  const rotulo = tempo > 1 ? 'Continuar de onde parou' : 'Reproduzir';

  return (
    <div className="mb-player-q">
      <div ref={quadro} className={`mb-player${ligado ? ' ligado' : ''}${emPe ? ' em-pe' : ''}${expandida ? ' cheia' : ''}${preencher ? ' preencher' : ''}`}>
        <div className="mb-tela">
          {ligado ? <div ref={caixa} className="mb-video" title={aula.video.provedor === 'youtube' ? `Vídeo do ${PROVEDORES.youtube}` : aula.titulo} /> : <>
            {imagem && <img src={arquivo(imagem)} alt="" />}<span className="mb-tela-s" />
            <button type="button" className="mb-play" aria-label={`${rotulo}: ${aula.titulo}`} title={rotulo} onClick={tocar}><Icone n="play" t={40} /></button>
            <div className="mb-tela-i"><small>{info}</small><strong>{aula.titulo}</strong></div>
            <div className="mb-tela-b"><span className="mb-pct"><span style={{ width: `${duracao ? tempo / duracao * 100 : 0}%` }} /></span><small>{relogio(tempo)} / {relogio(duracao)}</small></div>
          </>}
        </div>
        {expandida && <div className={`mb-cheia-b${quieto ? ' quieto' : ''}`}>
          {ligado && integrado && <button type="button" aria-pressed={preencher} onClick={() => setPreencher(!preencher)}><Icone n={preencher ? 'encolher' : 'expandir'} t={20} /> {preencher ? 'Tamanho original' : 'Preencher a tela'}</button>}
          <button type="button" aria-label="Sair da tela cheia" onClick={encolher}><Icone n="x" t={22} /></button>
        </div>}
        {ligado && !COM_CONTROLES.includes(aula.video.provedor) && <div className="mb-ctrl" role="group" aria-label="Controles do vídeo">
          <button type="button" disabled={!pronto} aria-label={tocando ? 'Pausar' : 'Reproduzir'} title={tocando ? 'Pausar' : 'Reproduzir'} onClick={() => (tocando ? video.current?.pausar() : tocar())}><Icone n={tocando ? 'pausa' : 'play'} t={20} /></button>
          <small>{relogio(tempo)}</small>
          <input type="range" min={0} max={Math.floor(duracao) || 1} step={1} value={Math.floor(tempo)} disabled={!pronto} aria-label="Posição do vídeo" aria-valuetext={relogio(tempo)} style={{ '--p': `${duracao ? tempo / duracao * 100 : 0}%` }}
            onPointerDown={() => { arrastando.current = true; }} onPointerUp={e => { arrastando.current = false; ir(Number(e.currentTarget.value)); }} onPointerCancel={() => { arrastando.current = false; }}
            onChange={e => { const s = Number(e.target.value); if (arrastando.current) setTempo(s); else ir(s); }} />
          <small>{relogio(duracao)}</small>
          <select value={vel} disabled={!pronto} aria-label="Velocidade" title="Velocidade" onChange={e => trocarVel(Number(e.target.value))}>{VELOCIDADES.map(v => <option key={v} value={v}>{String(v).replace('.', ',')}x</option>)}</select>
          <button type="button" disabled={!pronto} aria-label={mudo ? 'Ligar o som' : 'Desligar o som'} title={mudo ? 'Ligar o som' : 'Desligar o som'} onClick={() => { video.current?.mudo(!mudo); setMudo(!mudo); }}><Icone n={mudo ? 'mudo' : 'som'} t={20} /></button>
          <button type="button" className="mb-cc" disabled={!pronto} aria-pressed={legenda} aria-label="Legendas" title="Legendas (quando o vídeo tiver)" onClick={() => { video.current?.legenda(!legenda); setLegenda(!legenda); }}>CC</button>
          <button type="button" aria-label="Tela cheia" title="Tela cheia" onClick={cheia}><Icone n="cheia" t={19} /></button>
        </div>}
      </div>
      {app && <button type="button" className="mb-btn fino mb-abre-cheia" onClick={entrar}><Icone n="cheia" t={17} /> Tela cheia</button>}
      {erro && <p className="mb-player-n ruim" role="alert">{erro}</p>}
      {!erro && <p className="mb-player-n" role="status">{aviso || (offline ? 'Sem conexão: o progresso será enviado quando ela voltar.' : parte >= MINIMO ? `Você assistiu ${pct}% deste vídeo.` : `Você assistiu ${pct}% deste vídeo. Com ${MINIMO * 100}%, a aula é concluída.`)}</p>}
    </div>
  );
}
