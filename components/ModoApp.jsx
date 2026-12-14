'use client';
// Telas de fora da moldura da Academy (login, senha, convite, sem acesso) quando o site está aberto no aplicativo: as mesmas telas, com o visual da Academy. No navegador, nada muda.
import { createContext, useContext, useEffect } from 'react';
import { iniciar } from './membros/nativo';
import './membros/membros.css';

const Ctx = createContext(false);
export const useApp = () => useContext(Ctx);

export default function ModoApp({ app, fonte = '', children }) {
  useEffect(() => { if (app) iniciar({ claro: false }); }, [app]);
  return app ? <Ctx.Provider value><div className={`mb-app mb-entrada ${fonte}`} data-app data-tema="escuro">{children}</div></Ctx.Provider> : children;
}
