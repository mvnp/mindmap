'use client';
import Link from 'next/link';
import { arquivo } from './Pecas';
import { iniciais, useMembros } from './Shell';

export default function EscolherAcademy() {
  const { areas } = useMembros();
  return (
    <main className="mb-pagina mb-escolha">
      <h1>Qual Academy quer acessar?</h1>
      <div>{areas.map(a => <Link key={a.id} href={a.url}>
        {a.headline ? <img src={arquivo(a.headline)} alt="" /> : <span aria-hidden>{iniciais(a.nome)}</span>}
        <b>{a.nome}</b>{a.professores && <small>{a.professores}</small>}
      </Link>)}</div>
    </main>
  );
}
