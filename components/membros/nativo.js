// O navegador, inclusive com o user agent de teste, não chama plugins.
const android = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android';

export function ouvir(evento, receber) {
  if (!android()) return;
  let ativo = true;
  const inscricao = import('@capacitor/app').then(({ App }) => App.addListener(evento, e => { if (ativo) receber(e); }));
  return () => { ativo = false; inscricao.then(i => i.remove()); };
}

let fila = Promise.resolve();
export function orientar(orientation) {
  if (!android()) return;
  fila = fila.then(async () => {
    const { ScreenOrientation } = await import('@capacitor/screen-orientation');
    if (orientation) await ScreenOrientation.lock({ orientation });
    else await ScreenOrientation.unlock();
  }).catch(() => {});
}

export async function barras(ocultar) {
  if (!android()) return;
  const { SystemBars } = await import('@capacitor/core');
  if (ocultar) await SystemBars.hide();
  else await SystemBars.show();
}

export async function temaNativo(tema) {
  if (!android()) return;
  const { SystemBars, SystemBarsStyle } = await import('@capacitor/core');
  await SystemBars.setStyle({ style: tema === 'claro' ? SystemBarsStyle.Light : SystemBarsStyle.Dark });
}

export function voltarNoApp(inicio) {
  return ouvir('backButton', async ({ canGoBack }) => {
    const cheia = document.querySelector('.mb-player.cheia .mb-ampliar');
    if (cheia) return cheia.click();
    const janela = document.querySelector('[role="dialog"]');
    if (janela) return janela.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const fechar = document.querySelector('.mb-conta[aria-expanded=true], .mb-busca.on [aria-label="Fechar a busca"]');
    if (fechar) return fechar.click();
    const { pathname, search } = location;
    if (pathname === '/login' || (!search && [inicio, '/membros'].includes(pathname))) {
      const { App } = await import('@capacitor/app');
      return App.exitApp();
    }
    if (pathname === inicio && search) return location.replace(inicio);
    if (canGoBack) history.back();
    else location.replace(inicio);
  });
}

const pasta = 'academy-anexos', limite = 25 * 1024 * 1024;
let geracao = 0;
let gravando = Promise.resolve();
export async function limparAnexos() {
  if (!android()) return;
  geracao++;
  await gravando.catch(() => {});
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  await Filesystem.rmdir({ directory: Directory.Cache, path: pasta, recursive: true }).catch(() => {});
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(leitor.error);
    leitor.onload = () => resolve(leitor.result.split(',')[1]);
    leitor.readAsDataURL(blob);
  });
}

export async function anexo(f, url, compartilhar) {
  if (!android()) return;
  const sessao = geracao;
  if (f.tamanho > limite) throw Error('O limite por arquivo é de 25 MB.');
  const resposta = await fetch(url, { credentials: 'same-origin', redirect: 'error', cache: 'no-store' });
  if (!resposta.ok) throw Error('Não foi possível acessar o arquivo. Confira sua sessão.');
  if (Number(resposta.headers.get('content-length')) > limite) throw Error('O limite por arquivo é de 25 MB.');
  const blob = await resposta.blob();
  if (blob.size > limite) throw Error('O limite por arquivo é de 25 MB.');
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const nome = f.nome.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-90);
  const destino = { path: `${pasta}/${f.id}-${nome}`, directory: Directory.Cache };
  // Divide a transferência para não enviar 25 MB de uma vez pela ponte.
  gravando = gravando.catch(() => {}).then(async () => {
    const passo = 768 * 1024;
    for (let i = 0; i < blob.size; i += passo) {
      if (sessao !== geracao) return;
      const data = await base64(blob.slice(i, i + passo));
      if (!i) await Filesystem.writeFile({ ...destino, data, recursive: true });
      else await Filesystem.appendFile({ ...destino, data });
    }
  });
  await gravando;
  if (sessao !== geracao) return;
  const { uri } = await Filesystem.getUri(destino);
  if (compartilhar) {
    const { Share } = await import('@capacitor/share');
    await Share.share({ files: [uri], title: f.nome, dialogTitle: 'Salvar ou compartilhar' });
  } else {
    const { FileViewer } = await import('@capacitor/file-viewer');
    await FileViewer.openDocumentFromLocalPath({ path: decodeURIComponent(new URL(uri).pathname) });
  }
}
