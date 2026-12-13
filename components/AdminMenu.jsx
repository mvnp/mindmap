'use client';
// "Funções admin": seção recolhível das três sidebars, só para o master. O navegador lembra se ela estava aberta.
import { useEffect, useState } from 'react';

const ITENS = [
  { id: 'usuarios', nome: 'Usuários', dica: 'Listar, criar, editar, bloquear e excluir usuários', d: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.5a4 4 0 0 1 0 7M18.5 14.5A6 6 0 0 1 22 20v1' },
  { id: 'areas', nome: 'Academy', dica: 'Criar, editar, desativar e excluir Academies e vincular usuários a elas', d: 'M3 5h18v12H3zM10 8.5v5l4.5-2.5zM8 21h8' },
  { id: 'funcionalidades', nome: 'Funcionalidades', dica: 'Exportar e importar as funcionalidades futuras de cada ferramenta', d: 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8' },
  { id: 'smtp', nome: 'E-mail (SMTP)', dica: 'Conta que envia os e-mails do sistema e quem pode usá-la', d: 'M3 4h18v7H3zM3 13h18v7H3zM7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6' },
  { id: 'saldo', nome: 'Saldo de IA', dica: 'Quanto resta de saldo no Claude e no Codex', d: 'M3 7a2 2 0 0 1 2-2h12v3M3 7v11a2 2 0 0 0 2 2h15V8H5a2 2 0 0 1-2-1zM16 14h.01' },
  { id: 'banco', nome: 'Banco de dados', dica: 'Ver as tabelas e os dados do banco', d: 'M4 5c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' },
];
export const IconeAdmin = ({ id, size = 16 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ITENS.find(i => i.id === id).d} /></svg>;

// acoes: { usuarios, areas, funcionalidades, smtp, saldo, banco } (abrem cada tela) · trilho: sidebar fechada, só os ícones
export default function AdminMenu({ user, acoes, trilho }) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => { try { setAberto(localStorage.getItem('mm:admin') === '1'); } catch {} }, []);
  if (!user.master) return null;
  const botoes = ITENS.map(i => <button key={i.id} type="button" title={i.dica} aria-label={i.nome} onClick={acoes[i.id]}><IconeAdmin id={i.id} />{!trilho && i.nome}</button>);
  if (trilho) return <div className="u-actions">{botoes}</div>;
  const alterna = () => { try { localStorage.setItem('mm:admin', aberto ? '0' : '1'); } catch {} setAberto(!aberto); };
  return (
    <div className="adm">
      <button type="button" className="side-h" aria-expanded={aberto} onClick={alterna}>Funções admin
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></button>
      {aberto && <div className="adm-l">{botoes}</div>}
    </div>
  );
}
