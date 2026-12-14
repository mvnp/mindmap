'use client';
// Quem tem mais de uma Academy, ao entrar: escolhe qual abrir.
import Link from 'next/link';
import Icone from './Icone';
import { arquivo } from './Pecas';
import { sair, useMembros } from './Shell';

export default function EscolherAcademy() {
  const { areas } = useMembros();
  return (
    <main className="mb-pagina mb-escolher"><h1>Qual Academy quer acessar?</h1>
      <div>{areas.map(a => (
        <Link key={a.id} href={a.url}>
          <span>{a.headline ? <img src={arquivo(a.headline)} alt="" /> : <i aria-hidden>{a.nome.slice(0, 1).toUpperCase()}</i>}</span>
          <b>{a.nome}{!a.ativo && ' (inativa)'}</b>{a.professores && a.professores !== a.nome && <small>{a.professores}</small>}
        </Link>
      ))}</div>
      <button type="button" className="mb-btn" onClick={sair}><Icone n="sair" t={16} /> Sair da conta</button>
    </main>
  );
}
