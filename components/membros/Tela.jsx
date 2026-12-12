'use client';
// Escolhe a tela pelo endereço e guarda as ações do modo Editar, que são as mesmas em todas.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { NIVEIS, achar, partesDe } from '@/lib/membros-core';
import { call } from '../api';
import { Confirm } from '../roadmap/Modals';
import Categoria from './Categoria';
import Inicio from './Inicio';
import ItemModal from './ItemModal';
import Modulo from './Modulo';
import Relatorio from './Relatorio';
import { NaMoldura, useMembros } from './Shell';
import Vitrine from './Vitrine';

const DENTRO = { projeto: 'todos os cursos, categorias, módulos e aulas dele', curso: 'todas as categorias, módulos, aulas e matrículas dele', categoria: 'todos os módulos e aulas dela', modulo: 'todas as aulas dele', aula: 'os anexos dela' };

export default function Tela({ arvore }) {
  const { user, editando, moldura, setSuporte } = useMembros(), rota = usePathname(), router = useRouter(), busca = useSearchParams();
  const onde = useMemo(() => achar(arvore, partesDe(rota)), [arvore, rota]);
  const [dlg, setDlg] = useState(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('');
  const editar = user.master && editando, { projeto, curso, categoria, modulo } = onde, noPlayer = !!modulo && (editar || !modulo.bloqueado);

  const suporte = (projeto || arvore.find(p => p.suporte))?.suporte || '';
  useEffect(() => { setSuporte(suporte); return () => setSuporte(''); }, [suporte, setSuporte]);
  // tela nova começa no topo; trocar de aula, mesmo de outro módulo da categoria, não mexe na rolagem
  const tela = noPlayer ? `player ${categoria.id}` : `${rota}?${busca}`;
  useEffect(() => { if (moldura && !window.location.hash) moldura.scrollTop = 0; }, [tela, moldura]);

  const url = (nivel, id) => `/api/membros/itens/${nivel}/${id}`;
  const rodar = async fn => { setOcupado(true); setErro(''); try { await fn(); router.refresh(); } catch (e) { setErro(e.message); } setOcupado(false); };
  const acoes = {
    ocupado,
    mover: (nivel, x, d) => rodar(() => call(`${url(nivel, x.id)}/mover`, 'POST', { d })),
    clonar: (nivel, x) => rodar(() => call(`${url(nivel, x.id)}/clonar`, 'POST')),
    ativar: (nivel, x) => rodar(() => { const fd = new FormData(); fd.append('dados', JSON.stringify({ ativo: !x.ativo })); return call(url(nivel, x.id), 'PATCH', fd); }),
    // formato: proporção da capa do módulo (é a da categoria)
    novo: (nivel, pai, formato) => setDlg({ k: 'item', nivel, pai, formato }),
    editar: (nivel, x, formato) => setDlg({ k: 'item', nivel, id: x.id, url: x.url, formato }),
    excluir: (nivel, x) => setDlg({ k: 'excluir', nivel, x }),
    relatorio: c => setDlg({ k: 'relatorio', curso: c }),
  };
  const dentroDe = u => rota === u || rota.startsWith(`${u}/`), acima = u => u.slice(0, u.lastIndexOf('/'));
  // mudou o endereço do item em que se está (ou de algo acima dele): continua na mesma tela
  const salvo = (d, r) => {
    setDlg(null);
    const novo = d.url && `${acima(d.url)}/${r.slug}`;
    if (novo && novo !== d.url && dentroDe(d.url)) router.replace(novo + rota.slice(d.url.length)); else router.refresh();
  };
  const apagar = async ({ nivel, x }) => { await call(url(nivel, x.id), 'DELETE'); if (dentroDe(x.url)) router.replace(acima(x.url)); else router.refresh(); };

  const p = { arvore, onde, editar, acoes };
  return (
    <>
      {erro && <p className="mb-erro" role="alert">{erro} <button type="button" onClick={() => setErro('')}>Fechar</button></p>}
      {curso && !curso.liberado ? <Vitrine projeto={projeto} curso={curso} arvore={arvore} /> : noPlayer ? <Modulo key={categoria.id} {...p} /> : categoria ? <Categoria {...p} /> : <Inicio {...p} />}
      {dlg && <NaMoldura>
        {dlg.k === 'item' && <ItemModal {...dlg} onSalvo={r => salvo(dlg, r)} onClose={() => setDlg(null)} />}
        {dlg.k === 'relatorio' && <Relatorio curso={dlg.curso} onClose={() => setDlg(null)} />}
        {dlg.k === 'excluir' && <Confirm title={`Excluir “${dlg.x.titulo}”?`} onConfirm={() => apagar(dlg)} onClose={() => setDlg(null)}
          text={`Apaga ${['categoria', 'aula'].includes(dlg.nivel) ? 'a' : 'o'} ${NIVEIS[dlg.nivel].nome} e ${DENTRO[dlg.nivel]}, com os arquivos, os comentários e o progresso dos alunos. Não dá para desfazer.${'ativo' in dlg.x ? ' Para só bloquear para os alunos, deixe inativo.' : ''}`} />}
      </NaMoldura>}
    </>
  );
}
