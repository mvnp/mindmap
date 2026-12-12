// Adaptadores dos serviços de vídeo. Todos oferecem o mesmo contrato, e o Player não sabe de quem é o vídeo:
//   criar(caixa, { id, inicio, onPronto, onEstado, onErro }) → { tocar, pausar, ir, tempo, duracao, titulo, velocidade, mudo, legenda, destruir }
//   onEstado: 'tocando' | 'pausado' | 'carregando' | 'fim' · legenda(liga): começa desligada, porque o serviço escolhe o idioma sozinho
// Para entrar Vimeo, Panda ou Bunny: um adaptador novo aqui e o nome dele em PROVEDORES_ATIVOS (lib/membros-core.js).
let api;
const apiYoutube = () => (api ??= new Promise((ok, falha) => {
  if (window.YT?.Player) return ok(window.YT);
  const antes = window.onYouTubeIframeAPIReady, erro = () => { api = null; falha(new Error('Não foi possível carregar o YouTube. Confira a conexão ou o bloqueador de anúncios.')); };
  const prazo = setTimeout(erro, 15000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(prazo); antes?.(); ok(window.YT); };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(prazo); s.remove(); erro(); };
  document.head.append(s);
}));

const ERRO_YT = { 2: 'O link deste vídeo é inválido.', 5: 'O YouTube não conseguiu tocar este vídeo neste navegador.', 100: 'Este vídeo foi removido ou é privado.', 101: 'O dono deste vídeo não permite que ele toque fora do YouTube.', 153: 'O YouTube recusou o player nesta página.' };
ERRO_YT[150] = ERRO_YT[101];

function youtube(caixa, { id, inicio = 0, onPronto, onEstado, onErro, tocar = true }) {
  let p, vivo = true, comLegenda = false;
  const legendar = () => {
    if (!p?.setOption) return;
    const l = p.getOption?.('captions', 'tracklist') || [];
    p.setOption('captions', 'track', comLegenda ? l.find(x => /^pt/.test(x.languageCode)) || l.find(x => /^en/.test(x.languageCode)) || l[0] || { languageCode: 'pt' } : {});
  };
  // a API troca este elemento pelo iframe: fica fora do controle do React
  const el = document.createElement('div'); caixa.append(el);
  apiYoutube().then(YT => {
    if (!vivo) return;
    const { PLAYING, PAUSED, BUFFERING, ENDED } = YT.PlayerState, nomes = { [PLAYING]: 'tocando', [PAUSED]: 'pausado', [BUFFERING]: 'carregando', [ENDED]: 'fim' };
    const novo = new YT.Player(el, {
      width: '100%', height: '100%', videoId: id,
      playerVars: { autoplay: tocar ? 1 : 0, start: Math.floor(inicio), controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, hl: 'pt', cc_lang_pref: 'pt', origin: window.location.origin },
      events: {
        onReady: () => { if (!vivo) return; p = novo; onPronto?.(); },
        onStateChange: e => { if (vivo && nomes[e.data]) onEstado?.(nomes[e.data]); },
        onApiChange: () => legendar(),   // o módulo de legendas acabou de carregar
        onError: e => vivo && onErro?.(ERRO_YT[e.data] || 'O YouTube não conseguiu tocar este vídeo.'),
      },
    });
  }).catch(e => vivo && onErro?.(e.message));
  return {
    tocar: () => p?.playVideo(), pausar: () => p?.pauseVideo(), ir: s => p?.seekTo(s, true), tempo: () => p?.getCurrentTime() || 0, duracao: () => p?.getDuration() || 0, titulo: () => p?.getVideoData?.().title || '',
    velocidade: v => p?.setPlaybackRate(v), mudo: sim => (sim ? p?.mute() : p?.unMute()),
    legenda: sim => { comLegenda = sim; if (sim) p?.loadModule?.('captions'); legendar(); },
    destruir: () => { vivo = false; try { p?.destroy(); } catch {} p = null; caixa.replaceChildren(); },
  };
}
const ADAPTADORES = { youtube };
export const criarVideo = (provedor, ...resto) => ADAPTADORES[provedor](...resto);

// título e duração de um vídeo sem mostrá-lo: abre o player fora da tela, espera os dados e fecha. duracao 0 = não deu para ler
export function medirVideo(provedor, id) {
  return new Promise(fim => {
    const caixa = document.createElement('div'); caixa.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;height:200px'; document.body.append(caixa);
    let p, t = 0, feito = false;
    const sair = r => { if (feito) return; feito = true; clearTimeout(t); clearTimeout(prazo); p?.destruir(); caixa.remove(); fim(r); };
    const ler = () => { clearTimeout(t); const s = Math.round(p.duracao()); if (s > 0) sair({ titulo: p.titulo(), duracao: s }); else t = setTimeout(ler, 400); };
    const prazo = setTimeout(() => sair({ titulo: p?.titulo() || '', duracao: 0, erro: 'o vídeo não respondeu' }), 15000);
    p = criarVideo(provedor, caixa, { id, tocar: false, onPronto: ler, onEstado: ler, onErro: erro => sair({ titulo: '', duracao: 0, erro }) });
  });
}
