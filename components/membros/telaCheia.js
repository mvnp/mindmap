'use client';
// Tela cheia da aula no aplicativo. O Capacitor recusa a do HTML, então a nossa é uma classe no player (position: fixed), com a rotação e as barras do sistema por conta dos plugins.
// O iframe nunca muda de lugar no DOM: o vídeo recomeçaria. No navegador nada disto é usado: lá vale a tela cheia do próprio player.
import { useCallback, useEffect, useRef, useState } from 'react';
import { aoVoltar, girar, telaCheia } from './nativo';

const GUARDA = 'mm:mb:preencher';

// emPe: vídeo 9:16, que ocupa a tela sem girar. O 16:9 gira: pelo aparelho, enquanto a aula está aberta, ou pelo botão, mesmo com a rotação do aparelho desligada
export function useTelaCheia(app, emPe) {
  const [cheia, setCheia] = useState(false), [preencher, setPreencherS] = useState(false), espera = useRef(null);
  const parar = useCallback(() => { if (espera.current) window.removeEventListener('devicemotion', espera.current); espera.current = null; }, []);

  useEffect(() => {
    if (!app) return;
    try { setPreencherS(localStorage.getItem(GUARDA) === '1'); } catch {}
    if (emPe) return;
    const o = window.screen.orientation, virou = () => setCheia(o.type.startsWith('landscape'));
    girar('livre'); o?.addEventListener('change', virou);
    return () => { parar(); o?.removeEventListener('change', virou); girar('portrait'); };
  }, [app, emPe, parar]);

  const entrar = useCallback(() => { parar(); setCheia(true); if (!emPe) girar('landscape'); }, [emPe, parar]);
  const sair = useCallback(() => {
    setCheia(false); if (emPe) return;
    // o aparelho ainda está deitado na mão: fica em pé até ele ser endireitado, e só então volta a girar sozinho
    girar('portrait'); parar();
    const mediu = e => { const g = e.accelerationIncludingGravity; if (!g || !window.screen.orientation.type.startsWith('portrait')) return; if (Math.abs((window.screen.orientation.angle % 180 ? g.x : g.y) ?? 0) > 7) { parar(); girar('livre'); } };
    espera.current = mediu; window.addEventListener('devicemotion', mediu);
  }, [emPe, parar]);

  useEffect(() => {
    if (!app || !cheia) return;
    telaCheia(true); const solta = aoVoltar(sair);
    return () => { solta(); telaCheia(false); };
  }, [app, cheia, sair]);

  // preencher: o vídeo cobre a tela inteira, sem faixas pretas, cortando as sobras. A escolha vale para as próximas aulas
  const setPreencher = useCallback(v => { setPreencherS(v); try { localStorage.setItem(GUARDA, v ? '1' : '0'); } catch {} }, []);
  return { cheia, entrar, sair, preencher, setPreencher };
}
