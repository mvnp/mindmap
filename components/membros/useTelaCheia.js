import { useEffect, useState } from 'react';
import { barras, orientar } from './nativo';

// A rotação automática segue o aparelho. O botão pode forçar a orientação mesmo com a rotação travada.
export default function useTelaCheia(app, vertical) {
  const [inteira, setInteira] = useState(false);
  useEffect(() => {
    if (!app || vertical) return;
    const paisagem = matchMedia('(orientation: landscape)');
    const girou = () => setInteira(paisagem.matches);
    paisagem.addEventListener('change', girou);
    orientar(null);
    girou();
    return () => {
      paisagem.removeEventListener('change', girou);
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
        // Só libera de novo depois que o Android voltou à posição vertical.
      }
    }
    setInteira(!inteira);
  }
  return [inteira, alternar];
}
