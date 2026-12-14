// Roda dentro do player da Bunny, antes dele (MainActivity.prepararPlayer). A WebView não tem a tela cheia do HTML: aqui ela é trocada pela do aplicativo,
// que quem faz é a página da aula (components/membros/telaCheia.js). O botão do próprio player passa a funcionar, com o ícone certo.
// Mensagens { academy }: para a página, 'pronto' · 'cheia' { sim } · 'preencher' { sim } · 'toque'. Da página, 'estado' { cheia, preencher }.
(() => {
  if (window.top === window) return;
  const avisar = (academy, sim) => window.parent.postMessage({ academy, sim }, '*');
  let cheia = false, alvo = null;

  const ler = (tipo, nome, get) => Object.defineProperty(tipo.prototype, nome, { configurable: true, get });
  const atual = () => (cheia ? alvo || document.querySelector('media-controller') || document.documentElement : null);
  for (const n of ['fullscreenEnabled', 'webkitFullscreenEnabled']) ler(Document, n, () => true);
  for (const n of ['fullscreenElement', 'webkitFullscreenElement']) ler(Document, n, atual);
  ler(ShadowRoot, 'fullscreenElement', () => null);
  const entrar = function () { alvo = this; avisar('cheia', true); return Promise.resolve(); }, sair = () => { avisar('cheia', false); return Promise.resolve(); };
  for (const n of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) Element.prototype[n] = entrar;
  for (const n of ['exitFullscreen', 'webkitExitFullscreen', 'webkitCancelFullScreen']) Document.prototype[n] = sair;

  // preencher: o vídeo cobre a tela, cortando as sobras. Os controles continuam inteiros. A janela flutuante (pip) não existe na WebView: o botão sai
  const estilo = document.createElement('style'); estilo.textContent = 'media-pip-button { display: none !important; } html.academy-preencher [slot=media] { --media-object-fit: cover !important; } html.academy-preencher video { object-fit: cover !important; }';
  window.addEventListener('message', e => {
    if (e.source !== window.parent || e.data?.academy !== 'estado') return;
    const mudou = cheia !== !!e.data.cheia; cheia = !!e.data.cheia; if (!cheia) alvo = null;
    document.documentElement.classList.toggle('academy-preencher', cheia && !!e.data.preencher);
    if (mudou) (atual() || document).dispatchEvent(new Event('fullscreenchange', { bubbles: true, composed: true }));
  });

  // pinça: abrir os dedos preenche a tela, fechar volta ao tamanho original
  let inicio = 0;
  const distancia = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), ouvir = { capture: true, passive: true };
  window.addEventListener('touchstart', e => { inicio = e.touches.length === 2 ? distancia(e.touches) : 0; avisar('toque'); }, ouvir);
  window.addEventListener('touchmove', e => {
    if (!cheia || !inicio || e.touches.length !== 2) return;
    const r = distancia(e.touches) / inicio; if (r > 1.2 || r < 0.83) { inicio = 0; avisar('preencher', r > 1); }
  }, ouvir);

  const pronto = () => { document.head.append(estilo); avisar('pronto'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pronto); else pronto();
})();
