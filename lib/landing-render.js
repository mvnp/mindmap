// Monta o HTML final de uma landing page: a mesma montagem vale para a prévia do dono e para a página publicada.
// Segurança: a página sai no domínio do sistema, então o HTML gerado NUNCA executa código. Quem garante é o CSP da resposta: só roda o nosso
// script (com nonce), formulário só envia para o endereço de contato desta página e vídeo só vem do YouTube e do Vimeo.
import crypto from 'node:crypto';
import { LUGAR_VIDEO, ancoras, comVideo, esc, textosDe, videoDe } from './landing-core.js';
import { comProdutos } from './landing-produtos.js';
import { imagensUsadas, secoesDe, vslDe } from './landing.js';

// base igual em toda página: sem ela, cada página teria de repetir. A barra de rolagem é a discreta do sistema, num cinza que serve a fundo claro e escuro. O CSS da página vem depois e vale mais
const BASE = `*,*::before,*::after{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;line-height:1.6;overflow-wrap:break-word}
img,svg,video,iframe{max-width:100%}img{height:auto}iframe{border:0}input,select,textarea,button{font:inherit}summary{cursor:pointer}[hidden]{display:none!important}
::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-track,::-webkit-scrollbar-corner{background:transparent}::-webkit-scrollbar-button{display:none}::-webkit-scrollbar-thumb{background:#8886;border:2px solid transparent;border-radius:8px;background-clip:padding-box}::-webkit-scrollbar-thumb:hover{background-color:#888b}@supports not selector(::-webkit-scrollbar){*{scrollbar-width:thin;scrollbar-color:#8886 transparent}}
.lp-mel{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}
.lp-aviso{position:fixed;z-index:2147483000;left:50%;bottom:24px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);padding:14px 20px;border-radius:12px;background:#12663f;color:#fff;font:600 16px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px #0005}.lp-aviso.erro{background:#a3261b}
.lp-js [data-lp-anima]{opacity:0;transform:translateY(18px);transition:opacity .6s ease,transform .6s ease}.lp-js [data-lp-anima].lp-visto{opacity:1;transform:none}
[data-lp-carrossel]{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory}[data-lp-carrossel]>*{flex:none;scroll-snap-align:start}
.lp-vsl{padding:clamp(24px,5vw,56px) 0}.lp-vsl-caixa{width:min(100% - 40px,960px);margin-inline:auto}.lp-vsl-caixa>[data-lp-video]{border-radius:16px}
.lp-hvsl{display:grid;gap:clamp(28px,4vw,60px);align-items:center;width:min(100% - 40px,1280px);margin-inline:auto}.lp-hvsl>*{min-width:0}.lp-hvsl-t>*{max-width:none;margin-inline:0;padding-inline:0}@media(min-width:861px){.lp-hvsl{grid-template-columns:1fr 1.1fr}}
.lp-cta-vsl{margin:clamp(36px,5vw,60px) 20px 0;text-align:center}.lp-cta-vsl a{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;max-width:100%;padding:14px 34px;border-radius:10px;font-weight:700;font-size:clamp(17px,2vw,20px);line-height:1.25;text-decoration:none;box-shadow:0 0 22px 2px var(--lp-luz);transition:filter .2s,opacity .4s;animation:lp-luz 2.8s ease-in-out infinite}@keyframes lp-luz{0%,100%{box-shadow:0 0 10px 0 var(--lp-luz);filter:brightness(.96)}50%{box-shadow:0 0 22px 5px var(--lp-luz),0 0 64px 14px var(--lp-luz);filter:brightness(1.18)}}.lp-cta-vsl a:hover{animation-play-state:paused}.lp-cta-vsl a:focus-visible{outline:3px solid currentColor;outline-offset:3px}.lp-cta-vsl a[aria-disabled]{opacity:.45;filter:grayscale(.7);box-shadow:none;animation:none;cursor:not-allowed}
.lp-barra{position:absolute;left:0;right:0;bottom:0;z-index:2;height:6px;background:#3a3a3a}.lp-barra i{display:block;width:0;height:100%;transition:width .5s linear}[data-lp-video].lp-tocou>iframe{height:calc(100% - 6px)}[data-lp-video]>iframe.lp-pausado{visibility:hidden}
[data-lp-video]{position:relative;width:100%;border-radius:14px;aspect-ratio:16/9;overflow:hidden;background:#000}[data-lp-video][data-lp-vertical]{aspect-ratio:9/16;max-width:400px;margin-inline:auto}
[data-lp-video][data-lp-video]>:is(img,iframe){position:absolute;inset:0;width:100%;height:100%;max-width:none;margin:0;object-fit:cover}
[data-lp-video]>.lp-play{position:absolute;inset:0;z-index:1;width:100%;height:100%;margin:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;cursor:pointer;display:grid;place-items:center}[data-lp-video]>.lp-play:focus-visible{outline:3px solid #fff;outline-offset:-6px}
.lp-play svg{width:clamp(60px,10vw,92px);height:auto;filter:drop-shadow(0 6px 20px #0007);transition:transform .2s}.lp-play:hover svg{transform:scale(1.07)}.lp-semvideo{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:16px;text-align:center;color:#fff;font:600 16px/1.4 system-ui,sans-serif}
.lp-prod-caixa{width:min(100% - 40px,960px);margin-inline:auto;padding:clamp(28px,5vw,64px) 0}
.lp-prod{display:grid;gap:clamp(20px,3vw,36px);align-items:center;padding:clamp(18px,3vw,32px);border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:18px;text-align:left}@media(min-width:760px){.lp-prod:has(.lp-prod-i){grid-template-columns:1fr 1fr}}.lp-prod-i img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px}
.lp-prod-c{display:flex;flex-direction:column;align-items:flex-start;gap:12px;min-width:0}.lp-prod-c :is(h3,p,ul){margin:0}.lp-prod-c h3{font-size:clamp(22px,3vw,30px);line-height:1.2}.lp-prod-c ul{padding-left:1.15em}.lp-prod-c li{margin:3px 0}.lp-prod-s{padding:4px 12px;border-radius:99px;background:#ffd34d;color:#3a2a00;font-size:14px;font-weight:700}
.lp-prod-p strong{font-size:clamp(28px,4vw,38px);line-height:1.15}.lp-prod-p s{opacity:.75}.lp-prod-p :is(span,small){display:block}.lp-prod-p small{font-size:14px;opacity:.85}.lp-prod-b{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:12px 34px;border-radius:10px;background:#157347;color:#fff;font-size:18px;font-weight:700;text-decoration:none}.lp-prod-b:hover{filter:brightness(1.1)}.lp-prod-b:focus-visible{outline:3px solid currentColor;outline-offset:3px}.lp-prod-x{margin:0;padding:24px;border:2px dashed #c98a1b;border-radius:12px;text-align:center}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.lp-js [data-lp-anima]{opacity:1;transform:none;transition:none}.lp-cta-vsl a{animation:none}}`;

// a legenda sai porque o YouTube a liga sozinho, em qualquer idioma, e sem os comandos o visitante não teria como desligar
// ao pausar, o player dá lugar à capa, porque parado o YouTube mostra título, logotipo e outros vídeos
// barra de avanço: anda mais rápido no começo e mais devagar no fim, e só completa quando o vídeo acaba. Não mostra minutos nem porcentagem
// vídeo da página: capa e botão; o YouTube só entra no clique, sem os comandos dele, e no fim volta a capa (sem as sugestões de outros vídeos)
// o único script da página. As seções o usam por atributos data-lp-* (documentados no prompt da IA: lib/landing-ai.js)
const SCRIPT = `document.documentElement.classList.add('lp-js');addEventListener('DOMContentLoaded',function(){
var d=document,todos=function(s,f){d.querySelectorAll(s).forEach(f)},alvo=function(v){try{return d.querySelector(v)}catch(e){return null}};
todos('[data-lp-menu]',function(b){var m=alvo(b.dataset.lpMenu);if(!m)return;var muda=function(v){m.classList.toggle('aberto',v);b.setAttribute('aria-expanded',v)};muda(false);b.addEventListener('click',function(){muda(!m.classList.contains('aberto'))});m.addEventListener('click',function(e){if(e.target.closest('a'))muda(false)})});
todos('[data-lp-contador]',function(c){var fim=new Date(c.dataset.lpContador).getTime();if(isNaN(fim))return;var p=function(k,v){var e=c.querySelector('[data-lp-'+k+']');if(e)e.textContent=String(v).padStart(2,'0');return!!e};var t=function(){var s=Math.max(0,Math.floor((fim-Date.now())/1000)),D=Math.floor(s/86400),H=Math.floor(s/3600)%24,M=Math.floor(s/60)%60,S=s%60;var tem=[p('dias',D),p('horas',H),p('minutos',M),p('segundos',S)];if(tem.indexOf(true)<0)c.textContent=D+'d '+H+'h '+M+'min '+S+'s';if(!s)clearInterval(i)};var i=setInterval(t,1000);t()});
todos('[data-lp-anterior],[data-lp-proximo]',function(b){var ant=b.hasAttribute('data-lp-anterior'),c=alvo(b.getAttribute(ant?'data-lp-anterior':'data-lp-proximo'));if(c)b.addEventListener('click',function(){c.scrollBy({left:(ant?-1:1)*c.clientWidth*.9,behavior:'smooth'})})});
todos('input[type=tel]',function(i){i.addEventListener('input',function(){if(i.value.trim()[0]==='+')return;var n=i.value.replace(/\\D/g,'').slice(0,11),k=n.length>10?7:6;i.value=n.length<3?n:'('+n.slice(0,2)+') '+n.slice(2,k)+(n.length>k?'-'+n.slice(k):'')})});
if('IntersectionObserver'in window){var o=new IntersectionObserver(function(l){l.forEach(function(e){if(e.isIntersecting){e.target.classList.add('lp-visto');o.unobserve(e.target)}})},{threshold:.12});todos('[data-lp-anima]',function(e){o.observe(e)})}else todos('[data-lp-anima]',function(e){e.classList.add('lp-visto')});
todos('[data-lp-video]',function(v){var b=v.querySelector('.lp-play'),c=v.querySelector('.lp-capa'),O='https://www.youtube-nocookie.com',f=null;if(!b)return;
var menor=function(){if(c.naturalWidth<200&&c.src.indexOf('maxres')>0)c.src=c.src.replace('maxresdefault','hqdefault')};c.addEventListener('load',menor);c.addEventListener('error',menor);if(c.complete)menor();
var barra=v.getAttribute('data-lp-barra'),i=null,manda=function(x,y){f.contentWindow.postMessage(JSON.stringify({event:'command',func:x,args:y||[]}),O)},
libera=function(){todos('[data-lp-fim]',function(a){a.href=a.getAttribute('data-lp-fim');a.removeAttribute('data-lp-fim');a.removeAttribute('aria-disabled');a.removeAttribute('role');a.removeAttribute('tabindex');})};
b.addEventListener('click',function(){if(f){manda('playVideo');return}
f=d.createElement('iframe');f.title='Vídeo';f.allow='autoplay; encrypted-media';f.src=O+'/embed/'+v.getAttribute('data-lp-video')+'?autoplay=1&controls=0&disablekb=1&fs=0&rel=0&playsinline=1&iv_load_policy=3&hl=pt&enablejsapi=1&origin='+encodeURIComponent(location.origin);f.addEventListener('load',function(){if(f)f.contentWindow.postMessage('{"event":"listening","id":1,"channel":"widget"}',O)});
if(barra&&!i){var t=d.createElement('div');t.className='lp-barra';t.setAttribute('aria-hidden','true');i=d.createElement('i');i.style.background=barra;t.appendChild(i);v.appendChild(t);v.classList.add('lp-tocou')}if(i)i.style.width='0';v.appendChild(f);b.hidden=true});
addEventListener('message',function(e){if(!f||e.source!==f.contentWindow||e.origin!==O)return;var m;try{m=JSON.parse(e.data)}catch(x){return}if(!m)return;var n=m.info||{},s=n.playerState;if(m.event==='onReady'){manda('addEventListener',['onApiChange']);manda('addEventListener',['onError'])}if(m.event==='onError'){libera();return}if(m.event==='onApiChange'||s===1)manda('setOption',['captions','track',{}]);
if(n.duration)v.lpD=n.duration;if(i&&n.currentTime&&v.lpD)i.style.width=100*Math.pow(Math.min(1,n.currentTime/v.lpD),.45)+'%';
if(s===1){f.classList.remove('lp-pausado');b.hidden=true}if(s===2){f.classList.add('lp-pausado');b.hidden=false;b.setAttribute('aria-label','Continuar o vídeo')}
if(s===0){libera();if(i)i.style.width='100%';f.remove();f=null;b.hidden=false;b.setAttribute('aria-label','Assistir de novo')}})});
todos('.lp-aviso',function(a){setTimeout(function(){a.remove()},9000)});
__PREVIA__});`;
// na prévia: guarda a rolagem entre uma recarga e outra, vai até a seção que acabou de mudar e não deixa enviar formulário
const PREVIA = `var k='lp:rol:'+location.pathname,s=new URLSearchParams(location.search).get('s'),a=s&&d.getElementById(s);try{if(a)a.scrollIntoView({behavior:'instant'});else scrollTo({top:Number(sessionStorage.getItem(k))||0,behavior:'instant'});addEventListener('scroll',function(){sessionStorage.setItem(k,scrollY)},{passive:true})}catch(e){}
d.addEventListener('submit',function(e){e.preventDefault();var v=d.createElement('div');v.className='lp-aviso';v.textContent='Prévia: o formulário só envia na página publicada.';d.body.append(v);setTimeout(function(){v.remove()},3500)},true);`;

const host = req => { const h = req.headers.get('x-forwarded-host') || req.headers.get('host') || ''; return /^[\w.:[\]-]+$/.test(h) ? h : ''; };

// form: endereço que recebe os formulários (nulo na prévia)
function cabecalhos(nonce, form, extra) {
  return {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': ["default-src 'none'", `script-src 'nonce-${nonce}'`, "style-src 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com data:', "img-src 'self' data: https:", 'media-src https:',
      'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com', `form-action ${form || "'none'"}`, "base-uri 'none'", "object-src 'none'", "connect-src 'none'", "frame-ancestors 'self'"].join('; '),
    ...extra,
  };
}

// base: caminho público da página ('' no domínio próprio) · arquivo(id): endereço de uma imagem · capa(produto): o da capa de um produto do catálogo · previa: aberta pelo dono · textos: marca cada texto, para o "Refinar" do editor (components/landing/Refinar.jsx) · aviso: { t, erro? }
export function renderPagina(req, p, { base, arquivo, capa, previa = false, textos = false, aviso = null, status = 200 }) {
  const secoes = secoesDe(p.id).filter(s => s.ativo), anc = ancoras(secoes), nonce = crypto.randomBytes(16).toString('base64');
  const trocar = t => t.replace(/\barquivo:(\d+)/g, (_, id) => esc(arquivo(id)));
  // todo formulário envia para cá, seja qual for o destino escrito nele, e leva um campo-armadilha que só robô preenche
  const formularios = h => h.replace(/<form\b[^>]*>/gi, tag => `${tag.slice(0, 5)}${tag.slice(5, -1).replace(/\/$/, '').replace(/\s(?:action|method|target|enctype)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/gi, '')} action="${esc(base)}/contato" method="post"><span class="lp-mel" aria-hidden="true"><input name="_site" tabindex="-1" autocomplete="off"></span>`);
  const v = videoDe(p.video), op = vslDe(p), video = h => h.replace(LUGAR_VIDEO, tag => {
    const t = tag.replace(/\sdata-lp-video(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?/gi, '').replace(/\s*\/?>$/, '');
    if (!v) return previa ? `${t} data-lp-video=""><p class="lp-semvideo">Cole o link do vídeo do YouTube em “Editar”</p>` : `${t} hidden>`;
    return `${t} data-lp-video="${v.id}"${v.vertical ? ' data-lp-vertical' : ''}${op.barra ? ` data-lp-barra="${esc(op.cor)}"` : ''}><img class="lp-capa" src="https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg" alt=""><button type="button" class="lp-play" aria-label="Assistir ao vídeo"><svg viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="44" fill="#000b" stroke="#fff" stroke-width="3"/><path d="M37 28l29 18-29 18z" fill="#fff"/></svg></button>`;
  });
  const marcar = s => { if (!textos) return s.html; let h = '', de = 0; textosDe(s.html).forEach((t, n) => { h += `${s.html.slice(de, t.ini)}<!--lp:${s.id}:${n}-->`; de = t.ini; }); return h + s.html.slice(de); };
  const hvsl = (s, h) => (op.hvsl && s.tipo === 'headline' && (v || previa) ? comVideo(h) : h);
  // botão da CTAVSL. Sem link, leva ao formulário da página. Para ativar no fim, o endereço fica guardado e o script o devolve quando o vídeo acaba
  const comForm = secoes.find(s => /<form\b/i.test(s.html)), destino = op.link || (comForm ? `#${anc.get(comForm.id)}` : '#'), espera = op.quando === 'fim' && !!v;
  const cta = s => (s.tipo !== 'vsl' || !op.botao ? '' : `\n<div class="lp-cta-vsl"><a ${espera ? `role="link" tabindex="0" aria-disabled="true" data-lp-fim="${esc(destino)}"` : `href="${esc(destino)}"`}${/^https?:/i.test(destino) ? ' target="_blank" rel="noopener"' : ''} style="--lp-luz:${esc(op.cor)}99;background:${esc(op.cor)};color:${esc(op.cor_texto)}">${esc(op.texto)}</a></div>`);
  const corpo = secoes.map(s => `<div id="${anc.get(s.id)}" class="lp-secao lp-${anc.get(s.id)}">\n${formularios(comProdutos(video(hvsl(s, trocar(marcar(s)))), p, { capa, previa }))}${cta(s)}\n</div>`).join('\n');
  const publica = p.situacao === 'publica' && !previa, h = host(req), origem = h && `${(req.headers.get('x-forwarded-proto') || new URL(req.url).protocol.replace(':', '')) === 'https' ? 'https' : 'http'}://${h}`;
  const img = publica && origem && imagensUsadas(p, secoes)[0], desc = esc(p.descricao.replace(/\s+/g, ' ').slice(0, 300));
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.titulo)}</title>${desc && `\n<meta name="description" content="${desc}">`}
${publica ? `<meta property="og:type" content="website"><meta property="og:title" content="${esc(p.titulo)}">${desc && `<meta property="og:description" content="${desc}">`}${img ? `<meta property="og:image" content="${esc(origem + arquivo(img))}">` : ''}` : '<meta name="robots" content="noindex, nofollow">'}
<script nonce="${nonce}">${SCRIPT.replace('__PREVIA__', () => (previa ? PREVIA : ''))}</script>
<style>${BASE}</style>
<style>${trocar(p.css).replace(/<\/(?=style)/gi, '<\\/')}</style>
</head><body>
${corpo || '<p style="padding:20vh 24px;text-align:center;color:#666">Esta página ainda está vazia.</p>'}
${aviso ? `<div class="lp-aviso${aviso.erro ? ' erro' : ''}" role="status">${esc(aviso.t)}</div>` : ''}
</body></html>`;
  // o navegador também confere o destino do redirecionamento que responde ao formulário: por isso o endereço da própria página entra junto
  const form = previa || !h ? null : `${h}${base}/contato ${h}${base || '/'}`;
  return new Response(html, { status, headers: cabecalhos(nonce, form, publica ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }) });
}

// páginas do próprio sistema: pedir a senha e "não encontrada"
const simples = (req, titulo, corpo, { status = 200, form = null } = {}) => new Response(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${esc(titulo)}</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f5f7;color:#1c1e21;font:16px/1.5 system-ui,sans-serif}main{width:min(380px,100%);background:#fff;border:1px solid #dfe2e6;border-radius:14px;padding:28px}h1{margin:0 0 8px;font-size:22px}p{margin:0 0 16px;color:#555}label{display:block;font-weight:600;font-size:14px}input{width:100%;margin:6px 0 14px;padding:11px 12px;border:1px solid #b9bec5;border-radius:8px;font:inherit}button{width:100%;padding:12px;border:0;border-radius:8px;background:#1f5fbf;color:#fff;font:inherit;font-weight:700;cursor:pointer}:focus-visible{outline:3px solid #8db8f5;outline-offset:1px}.erro{color:#a3261b;font-weight:600}</style>
</head><body><main><h1>${esc(titulo)}</h1>${corpo}</main></body></html>`, { status, headers: cabecalhos('x', form, { 'X-Robots-Tag': 'noindex, nofollow' }) });
export const telaSenha = (req, base, erro, status = 200) => simples(req, 'Página protegida', `<p>Digite a senha que você recebeu para ver esta página.</p><form method="post" action="${esc(base)}/senha"><label>Senha<input type="password" name="senha" required maxlength="128" autofocus autocomplete="current-password"></label>${erro ? `<p class="erro" role="alert">${esc(erro)}</p>` : ''}<button>Abrir página</button></form>`, { status, form: `${host(req)}${base}/senha ${host(req)}${base || '/'}` });
export const naoEncontrada = req => simples(req, 'Página não encontrada', '<p style="margin:0">O endereço não existe ou a página não está no ar.</p>', { status: 404 });
