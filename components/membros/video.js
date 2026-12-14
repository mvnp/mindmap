// Adaptadores dos serviços de vídeo. Todos oferecem o mesmo contrato, e o Player não sabe de quem é o vídeo:
//   criar(caixa, { id, url, inicio, onPronto, onEstado, onErro }) → { tocar, pausar, ir, tempo, duracao, titulo, velocidade, mudo, legenda, destruir }
//   onEstado: 'tocando' | 'pausado' | 'carregando' | 'fim' · legenda(liga): começa desligada, porque o serviço escolhe o idioma sozinho
//   app, onQuadro, quadro(): só a Bunny, no aplicativo (veja abaixo)
//   url(): só a Bunny usa; busca no servidor { url } assinada, que dá o acesso ao vídeo
// Para entrar Vimeo ou Panda: um adaptador novo aqui e o nome dele em PROVEDORES_ATIVOS (lib/membros-core.js).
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
// Bunny: player em iframe, acompanhado pela biblioteca Player.js dela. Os controles são os do próprio player: não há como escondê-los, nem comando para qualidade e legendas
export const COM_CONTROLES = ['bunny'];
let apiB;
const apiBunny = () => (apiB ??= new Promise((ok, falha) => {
  if (window.playerjs) return ok(window.playerjs);
  const s = document.createElement('script'), erro = () => { apiB = null; clearTimeout(prazo); s.remove(); falha(new Error('Não foi possível carregar o player. Confira a conexão ou o bloqueador de anúncios.')); }, prazo = setTimeout(erro, 15000);
  s.src = 'https://assets.mediadelivery.net/playerjs/playerjs-latest.min.js'; s.onerror = erro; s.onload = () => { clearTimeout(prazo); if (window.playerjs) ok(window.playerjs); else erro(); };
  document.head.append(s);
}));
// No aplicativo, mobile/…/assets/player.js roda dentro do player e conversa com a página por mensagens { academy }: faz o botão de tela cheia dele pedir a nossa (onQuadro) e recebe o estado dela (quadro). Sem ele (WebView antiga), o botão some e fica só o nosso
const ORIGEM_BUNNY = 'https://player.mediadelivery.net';
function bunny(caixa, { url, app, onQuadro, inicio = 0, onPronto, onEstado, onErro, tocar = true }) {
  let p, el, vivo = true, tempo = inicio, duracao = 0, prazo = 0;
  const ouvir = e => { if (el && e.source === el.contentWindow && e.origin === ORIGEM_BUNNY && e.data?.academy) onQuadro?.(e.data); };
  if (app) window.addEventListener('message', ouvir);
  Promise.all([apiBunny(), url()]).then(([js, r]) => {
    if (!vivo) return;
    el = document.createElement('iframe');
    el.allow = app ? 'autoplay; encrypted-media' : 'autoplay; fullscreen; encrypted-media; picture-in-picture'; el.title = 'Vídeo'; el.referrerPolicy = 'strict-origin-when-cross-origin';
    el.src = `${r.url}&autoplay=${tocar}&preload=true&rememberPosition=false${inicio >= 1 ? `&t=${Math.floor(inicio)}` : ''}`;
    caixa.append(el);
    const novo = new js.Player(el), quando = (e, fn) => novo.on(e, d => { if (vivo) fn(d); });
    prazo = setTimeout(() => { if (vivo) onErro?.('O vídeo não respondeu. Recarregue a página e tente de novo.'); }, 25000);
    quando('ready', () => { if (p) return; clearTimeout(prazo); p = novo; p.getDuration(d => { if (!vivo) return; duracao = d || duracao; onPronto?.(); }); });
    quando('timeupdate', d => { tempo = d.seconds; duracao = d.duration || duracao; });
    quando('play', () => onEstado?.('tocando')); quando('pause', () => onEstado?.('pausado')); quando('ended', () => onEstado?.('fim'));
  }).catch(e => vivo && onErro?.(e.message));
  return {
    tocar: () => p?.play(), pausar: () => p?.pause(), ir: s => { tempo = s; p?.setCurrentTime(s); }, tempo: () => tempo, duracao: () => duracao, titulo: () => '',
    velocidade: v => p?.setPlaybackRate(v), mudo: sim => (sim ? p?.mute() : p?.unmute()), legenda: () => {},
    quadro: d => el?.contentWindow?.postMessage({ academy: 'estado', ...d }, ORIGEM_BUNNY),
    destruir: () => { vivo = false; clearTimeout(prazo); window.removeEventListener('message', ouvir); p = null; caixa.replaceChildren(); },
  };
}
const ADAPTADORES = { youtube, bunny };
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
