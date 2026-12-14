// O navegador, inclusive com o user agent de teste, não chama plugins.
const android = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android';

export function ouvir(evento, receber) {
  if (!android()) return;
  const inscricao = import('@capacitor/app').then(({ App }) => App.addListener(evento, receber));
  return () => { inscricao.then(i => i.remove()); };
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
