'use client';
// Página da categoria: a capa dela, a descrição e os módulos em grade. O projeto só organiza o modo Editar: o aluno não o vê em tela nenhuma.
import Link from 'next/link';
import Icone from './Icone';
import { CardModulo, ModulosEd } from './Inicio';
import { Card, Ferramentas } from './Pecas';

export default function Categoria({ onde: { projeto, curso, categoria: g, modulo }, editar, acoes }) {
  return (
    <main className="mb-pagina">
      <Link className="mb-voltar" href={curso.url}><Icone n="volta" t={16} /> {curso.titulo}</Link>
      <div className="mb-cat">
        <Card titulo={g.titulo} capa={g.capa} formato={g.formato} bloqueado={g.bloqueado} inativo />
        <div>{editar && <span className="mb-sobre">{projeto.titulo}</span>}<h1>{g.titulo}</h1>{g.resumo && <p className="mb-cat-r">{g.resumo}</p>}{g.descricao && <p className="mb-texto">{g.descricao}</p>}
          {(g.bloqueado || modulo?.bloqueado) && !editar && <p className="mb-trava"><Icone n="cadeado" t={16} /> {g.bloqueado ? 'Esta categoria' : `O módulo “${modulo.titulo}”`} está indisponível no momento.</p>}
          {editar && <Ferramentas acoes={acoes} nivel="categoria" item={g} i={curso.categorias.indexOf(g)} n={curso.categorias.length} />}</div>
      </div>
      <h2>Módulos</h2>
      {!g.modulos.length && !editar && <p className="mb-vazio">Nenhum módulo por aqui ainda.</p>}
      <div className="mb-grade">{editar ? ModulosEd({ g, acoes }) : g.modulos.map(m => <CardModulo key={m.id} m={{ ...m, formato: g.formato }} />)}</div>
    </main>
  );
}
