import { useEffect, useRef, useState } from 'react';
import { barras, orientar } from './nativo';

// A rotação automática segue o aparelho. O botão pode forçar a orientação mesmo com a rotação travada.
export default function useTelaCheia(app, vertical) {
  const reorientar = useRef(null);
  const [inteira, setInteira] = useState(false);
  useEffect(() => {
    if (!app || vertical) return;
    const paisagem = matchMedia('(orientation: landscape)');
    const girou = () => setInteira(paisagem.matches);
    // Depois de sair pelo botão, espera o aparelho ficar em pé para retomar a rotação automática.
    const emPe = e => {
      const g = e.accelerationIncludingGravity;
      if (g && Math.abs(g.y) > 7 && Math.abs(g.x) < 4 && !paisagem.matches) {
        window.removeEventListener('devicemotion', emPe);
        orientar(null);
      }
    };
    reorientar.current = () => window.addEventListener('devicemotion', emPe);
    paisagem.addEventListener('change', girou);
    orientar(null);
    girou();
    return () => {
      paisagem.removeEventListener('change', girou);
      reorientar.current = null;
      window.removeEventListener('devicemotion', emPe);
      orientar('portrait');
    };
  }, [app, vertical]);

  useEffect(() => {
    if (!app || !inteira) return;
    barras(true);
    return () => { barras(false); };
  }, [app, inteira]);

  function alternar() {
    if (!vertical) {
      if (!inteira) orientar('landscape');
      else {
        orientar('portrait');
        reorientar.current?.();
      }
    }
    setInteira(!inteira);
  }
  return [inteira, alternar];
}
