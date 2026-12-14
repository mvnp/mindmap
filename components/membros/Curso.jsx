'use client';
// Página do curso no aplicativo: tudo numa tela só. Categorias como títulos, módulos em acordeão com as aulas dentro.
import Link from 'next/link';
import { TIPOS_CURSO, andamento, diaBR, retomar } from '@/lib/membros-core';
import Conteudo from './Conteudo';
import Icone from './Icone';
import { Banner, Barrinha } from './Pecas';
import { useMembros } from './Shell';
import { Sobre } from './Vitrine';

export default function Curso({ curso: c, categoria }) {
  const { base } = useMembros(), abertos = c.categorias.flatMap(g => g.modulos).filter(m => !m.bloqueado), aulas = abertos.flatMap(m => m.aulas);
  const a = andamento(aulas), aula = retomar(aulas), daCategoria = categoria && retomar(categoria.modulos.filter(m => !m.bloqueado).flatMap(m => m.aulas));
  const inicial = abertos.find(m => m.aulas.some(x => x.id === (daCategoria || aula)?.id))?.id ?? null;   // o módulo em andamento
  return (
    <main className="mb-curso">
      <Banner imagem={c.headline || c.capa}>
        <Link className="mb-voltar" href={base}><Icone n="volta" t={18} /> Voltar</Link>
        <span className="mb-sobre">{TIPOS_CURSO[c.tipo]}</span><h1>{c.titulo}</h1>{c.resumo && <p>{c.resumo}</p>}
        {c.ate && <p className="mb-venceu">Seu acesso vai até {diaBR(c.ate)}.</p>}
        {aula && <div className="mb-acoes"><Link className="mb-btn claro" href={`${aula.url}#assistir`}><Icone n="play" t={18} /> {a.visto ? 'Continuar' : 'Começar'}</Link></div>}
        {a.total > 0 && <div className="mb-banner-p"><Barrinha pct={a.pct} /><small>{a.pct}% concluído</small></div>}
      </Banner>
      <div className="mb-curso-c">
        {!c.categorias.length && <p className="mb-vazio">As aulas ainda estão sendo preparadas. Volte em breve.</p>}
        {c.categorias.filter(g => g.modulos.length || g.bloqueado).map(g => (
          <section key={g.id} aria-label={g.titulo}><h2>{g.titulo}{g.bloqueado && <Icone n="cadeado" t={16} />}</h2>
            {g.modulos.length > 0 && <div className="mb-lado"><Conteudo modulos={g.modulos} inicial={g.modulos.some(m => m.id === inicial) ? inicial : null} /></div>}
          </section>
        ))}
        <Sobre c={c} temas={c.hashtags} />
      </div>
    </main>
  );
}
