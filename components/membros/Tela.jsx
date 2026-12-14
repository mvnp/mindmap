'use client';
// Escolhe a tela pelo endereço e guarda as ações do modo Editar, que são as mesmas em todas.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { achar, nomeDe, partesDe } from '@/lib/membros-core';
import { call } from '../api';
import { Confirm } from '../roadmap/Modals';
import AreaModal from './AreaModal';
import Categoria from './Categoria';
import Curso from './Curso';
import Inicio from './Inicio';
import ItemModal from './ItemModal';
import Modulo from './Modulo';
import ProdutoModal from './ProdutoModal';
import { comProdutos } from './Produtos';
import Relatorio from './Relatorio';
import { NaMoldura, useMembros } from './Shell';
import Vitrine from './Vitrine';

const DENTRO = { projeto: 'todos os cursos, categorias, módulos e aulas dele', curso: 'todas as categorias, módulos, aulas e matrículas dele', categoria: 'todos os módulos e aulas dela', modulo: 'todas as aulas dele', aula: 'os anexos dela' };

export default function Tela(dados) {
  const { app, area, areas, base, editar, moldura, setSuporte } = useMembros();
  // com uma Academy aberta, nada das outras aparece, nem em "Mais como este"
  const { arvore, produtos } = useMemo(() => { const daqui = l => (area ? l.filter(x => x.area === area.id) : l); return comProdutos(daqui(dados.arvore), daqui(dados.produtos)); }, [dados.arvore, dados.produtos, area]);
  const rota = usePathname(), router = useRouter(), busca = useSearchParams();
  const onde = useMemo(() => achar(arvore, partesDe(rota)), [arvore, rota]);
  const [dlg, setDlg] = useState(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('');
  const { projeto, curso, categoria, modulo } = onde, noPlayer = !!modulo && (editar || !modulo.bloqueado);

  const suporte = (projeto || (area && arvore.find(p => p.suporte)))?.suporte || '';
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
    // formato: proporção da capa do módulo (é a da categoria). No produto, pai é o curso de onde vêm os textos e as capas
    novo: (nivel, pai, formato) => setDlg(nivel === 'produto' ? { k: 'produto', curso: pai } : { k: 'item', nivel, pai, formato }),
    editar: (nivel, x, formato) => setDlg({ k: nivel === 'produto' ? 'produto' : 'item', nivel, id: x.id, url: x.url, formato }),
    excluir: (nivel, x) => setDlg({ k: 'excluir', nivel, x }),
    relatorio: c => setDlg({ k: 'relatorio', curso: c }),
    area: () => setDlg({ k: 'area' }),
  };
  const dentroDe = u => rota === u || rota.startsWith(`${u}/`), acima = u => u.slice(0, u.lastIndexOf('/')), subir = u => (acima(u) === '/membros' ? base : acima(u));
  // mudou o endereço do item em que se está (ou de algo acima dele): continua na mesma tela
  const salvo = (d, r) => {
    setDlg(null);
    const novo = d.url && `${acima(d.url)}/${r.slug}`;
    if (novo && novo !== d.url && dentroDe(d.url)) router.replace(novo + rota.slice(d.url.length)); else router.refresh();
  };
  const apagar = async ({ nivel, x }) => { await call(url(nivel, x.id), 'DELETE'); if (dentroDe(x.url)) router.replace(subir(x.url)); else router.refresh(); };

  const areaSalva = a => { setDlg(null); if (rota === area.url && a.url !== area.url) window.location.replace(a.url); else router.refresh(); };

  const p = { arvore, produtos, onde, editar, acoes, areas: area ? [area] : areas };
  return (
    <>
      {erro && <p className="mb-erro" role="alert">{erro} <button type="button" onClick={() => setErro('')}>Fechar</button></p>}
      {curso && !curso.liberado ? <Vitrine curso={curso} arvore={arvore} /> : noPlayer ? <Modulo key={categoria.id} {...p} /> : app && curso ? <Curso key={curso.id} curso={curso} categoria={categoria} /> : categoria ? <Categoria {...p} /> : <Inicio {...p} />}
      {dlg && <NaMoldura>
        {dlg.k === 'item' && <ItemModal {...dlg} area={area?.id} onSalvo={r => salvo(dlg, r)} onClose={() => setDlg(null)} />}
        {dlg.k === 'produto' && <ProdutoModal id={dlg.id} area={area?.id} curso={dlg.curso} cursos={arvore.flatMap(y => y.cursos)} onSalvo={r => salvo(dlg, r)} onClose={() => setDlg(null)} />}
        {dlg.k === 'area' && <AreaModal area={area} onSalvo={areaSalva} onClose={() => setDlg(null)} />}
        {dlg.k === 'relatorio' && <Relatorio curso={dlg.curso} onClose={() => setDlg(null)} />}
        {dlg.k === 'excluir' && <Confirm title={`Excluir “${dlg.x.titulo}”?`} onConfirm={() => apagar(dlg)} onClose={() => setDlg(null)}
          text={dlg.nivel === 'produto' ? 'Apaga o produto e as capas dele. Os cursos continuam, e quem já tem o acesso não perde nada. Não dá para desfazer. Para só tirar da venda, deixe inativo.' : `Apaga ${['categoria', 'aula'].includes(dlg.nivel) ? 'a' : 'o'} ${nomeDe(dlg.nivel)} e ${DENTRO[dlg.nivel]}, com os arquivos, os comentários e o progresso dos alunos. Não dá para desfazer.${'ativo' in dlg.x ? ' Para só bloquear para os alunos, deixe inativo.' : ''}`} />}
      </NaMoldura>}
    </>
  );
}
