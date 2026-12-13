'use client';
// Aluno de mais de uma Academy, ao entrar: precisa escolher qual abrir.
import EscolherArea from '../EscolherArea';
import { sair, useMembros } from './Shell';

export default function EscolherAcademy() {
  const { moldura } = useMembros();
  return moldura && <EscolherArea alvo={moldura} obrigatorio rotuloSair="Sair da conta" onClose={sair} />;
}
