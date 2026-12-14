// Ponte com o aplicativo Android (mobile/). Os plugins só são baixados dentro do app; no navegador, nada daqui faz efeito.
// Quem decide a aparência é o servidor (lib/app.js). Aqui vale o que o próprio Capacitor diz: um user agent imitado não tem os recursos nativos.
export const noApp = () => typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();

const aviso = e => console.warn('app:', e?.message || e);
let carga;
const plugins = () => (carga ??= Promise.all([import('@capacitor/core'), import('@capacitor/app'), import('@capacitor/screen-orientation'), import('@capacitor/splash-screen')])
  .then(([core, app, giro, abertura]) => ({ barras: core.SystemBars, App: app.App, giro: giro.ScreenOrientation, abertura: abertura.SplashScreen })).catch(e => { carga = null; throw e; }));
// um pedido por vez, na ordem em que foram feitos: travar e soltar a rotação em seguida não pode chegar trocado
let fila = Promise.resolve();
const pedir = fn => { if (noApp()) fila = fila.then(plugins).then(fn).catch(aviso); return fila; };

/* ---------- abertura, barras do sistema e rotação ---------- */
let claro = false, cheia = false;
const estilo = p => p.barras.setStyle({ style: claro && !cheia ? 'LIGHT' : 'DARK' });   // DARK = fundo escuro, ícones claros
export function iniciar(o) { claro = o.claro; ouvir(); pedir(async p => { await estilo(p); await p.abertura.hide(); }); }
// sentido: 'livre' segue o aparelho · 'landscape' e 'portrait' prendem
export const girar = sentido => pedir(p => (sentido === 'livre' ? p.giro.unlock() : p.giro.lock({ orientation: sentido })));
export const telaCheia = sim => { cheia = sim; pedir(async p => { await (sim ? p.barras.hide() : p.barras.show()); await estilo(p); }); };

/* ---------- botão voltar: tela cheia → menu ou busca aberta → histórico → na tela inicial, sai do app ---------- */
const abertos = [];
// enquanto estiver aberto, o voltar chama fechar(). Devolve a função que desfaz
export function aoVoltar(fechar) { const x = { fechar }; abertos.push(x); return () => { const i = abertos.indexOf(x); if (i >= 0) abertos.splice(i, 1); }; }
const inicial = () => !window.location.search && /^\/(login|membros|membros\/area\/[^/]+)\/?$/.test(window.location.pathname);

const pausas = new Set();
// o aluno saiu do app: garantia para o caso de a WebView não avisar com visibilitychange
export function aoPausar(fn) { pausas.add(fn); return () => pausas.delete(fn); }

let ouvindo = false;
function ouvir() {
  if (ouvindo || !noApp()) return; ouvindo = true;
  pedir(async ({ App }) => {
    await App.addListener('backButton', ({ canGoBack }) => {
      const x = abertos.at(-1);
      if (x) x.fechar(); else if (inicial()) App.exitApp(); else if (canGoBack) window.history.back(); else window.location.replace('/membros');
    });
    await App.addListener('pause', () => pausas.forEach(fn => fn()));
  });
}

/* ---------- anexos: a WebView não baixa arquivos. Vão para o cache do app e daí para o visualizador ou o compartilhamento do Android ---------- */
const MAX = 25 * 1024 * 1024, PASTA = 'anexos';
const base64 = blob => new Promise((ok, falha) => { const l = new FileReader(); l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1)); l.onerror = () => falha(new Error('Não foi possível ler o arquivo.')); l.readAsDataURL(blob); });
async function guardar(f, url) {
  if (f.tamanho > MAX) throw new Error('Este arquivo é grande demais para abrir no aplicativo. Baixe pelo site.');
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  let r; try { r = await fetch(url); } catch { throw new Error('Sem conexão. Tente de novo.'); }
  if (!r.ok) throw new Error(r.status === 401 ? 'Sua sessão terminou. Entre de novo.' : 'Este arquivo não está disponível.');
  const nome = f.nome.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '_').slice(-120);
  return (await Filesystem.writeFile({ path: `${PASTA}/${f.id}/${nome}`, data: await base64(await r.blob()), directory: Directory.Cache, recursive: true })).uri;
}
export async function abrirAnexo(f, url) {
  const uri = await guardar(f, url), { FileViewer } = await import('@capacitor/file-viewer');
  try { await FileViewer.openDocumentFromLocalPath({ path: uri }); } catch (e) { aviso(e); throw new Error('Nenhum aplicativo deste aparelho abre este arquivo. Use “Baixar” para enviar a outro.'); }
}
export async function baixarAnexo(f, url) {
  const uri = await guardar(f, url), { Share } = await import('@capacitor/share');
  try { await Share.share({ title: f.nome, files: [uri], dialogTitle: 'Salvar ou enviar' }); } catch (e) { if (!/cancel/i.test(e?.message || '')) throw new Error('Não foi possível salvar o arquivo.'); }
}
// ao sair da conta, os arquivos dela não ficam no aparelho
export async function limparAnexos() {
  if (!noApp()) return;
  try { const { Filesystem, Directory } = await import('@capacitor/filesystem'); await Filesystem.rmdir({ path: PASTA, directory: Directory.Cache, recursive: true }); } catch { /* nada foi aberto */ }
}
