'use client';
// Catalog: tudo o que o ecossistema vende (cursos das Academies e acesso às ferramentas) e as compras.
// O cadastro usa o mesmo formulário dos produtos da Academy.
import { useEffect, useState } from 'react';
import { FERRAMENTAS, nomeFerramenta } from '@/lib/ferramentas';
import { TIPOS_PRODUTO, acessoTexto, diaBR, precoDe, reais, tipoDe } from '@/lib/membros-core';
import { call } from '../api';
import { CancelarCompra, RegistrarCompra, ValidadeModal, reativar, situacaoDa, validadeDa } from '../Compras';
import DbViewer from '../DbViewer';
import ToolSide from '../ToolSide';
import { Confirm } from '../roadmap/Modals';
import ProdutoModal from '../membros/ProdutoModal';
import '../roadmap/roadmap.css';
import '../membros/membros.css';
import './catalog.css';

const API = '/api/membros/itens/produto';
const semAcento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const form = dados => { const fd = new FormData(); fd.append('dados', JSON.stringify(dados)); return fd; };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export default function CatalogApp({ user, inicial }) {
  const [d, setD] = useState(inicial), [aba, setAba] = useState('produtos'), [sistema, setSistema] = useState(''), [busca, setBusca] = useState('');
  const [side, setSide] = useState(true), [dbOpen, setDbOpen] = useState(false), [dlg, setDlg] = useState(null), [erro, setErro] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (window.innerWidth < 900) setSide(false); }, []);   // em tela estreita, o menu cobriria a lista
  const ler = async () => setD(await call('/api/catalog'));
  const rodar = async fn => { setBusy(true); setErro(''); try { await fn(); await ler(); } catch (e) { setErro(e.message); } setBusy(false); };
  const salvo = () => { setDlg(null); rodar(async () => {}); };
  const logout = async () => { try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {} window.location.href = '/login'; };
  // o produto de curso precisa dos cursos da Academy dele
  const editar = p => (p.sistema !== 'membros' ? setDlg({ k: 'produto', id: p.id, catalogo: true })
    : rodar(async () => setDlg({ k: 'produto', id: p.id, area: p.area, cursos: (await call('/api/membros')).filter(x => x.area === p.area).flatMap(x => x.cursos) })));
  const comprar = () => rodar(async () => setDlg({ k: 'compra', pessoas: (await call('/api/admin/usuarios')).filter(u => !u.master).map(u => ({ nome: `${u.nome} ${u.sobrenome}`.trim(), email: u.email })) }));

  const q = semAcento(busca.trim()), doSistema = x => !sistema || x.sistema === sistema;
  const produtos = d.produtos.filter(p => doSistema(p) && (!q || semAcento(`${p.titulo} ${p.academy}`).includes(q)));
  const compras = d.compras.filter(c => doSistema(c) && (!q || semAcento(`${c.comprador} ${c.email} ${c.produto} ${c.transacao}`).includes(q)));
  const onde = x => (x.sistema === 'membros' ? `Academy${x.academy ? ` · ${x.academy}` : ''}` : nomeFerramenta(x.sistema));
  return (
    <div className={`rm-app cat-app${side ? ' side-open' : ''}`}>
      <ToolSide current="catalog" nome={['cata', 'log']} rotulo="Catalog" user={user} open={side} onToggle={() => setSide(s => !s)} onDb={() => setDbOpen(true)} onLogout={logout}><div className="rm-tree" /></ToolSide>
      <main className="rm-main"><div className="rm-page">
        <header className="rm-ph">
          <div><h1>Catalog</h1><p>{aba === 'produtos' ? 'Tudo o que o ecossistema vende. Aqui você cadastra o acesso às ferramentas; os cursos são cadastrados em Produtos, dentro de cada Academy.' : 'Quem comprou, o quê e até quando vale. Registrar uma compra libera o acesso na hora; cancelar tira.'}</p></div>
          <div className="rm-acts">
            <button type="button" className={`rm-btn${aba === 'compras' ? ' red' : ''}`} disabled={busy} onClick={comprar}>Registrar compra</button>
            <button type="button" className={`rm-btn${aba === 'produtos' ? ' red' : ''}`} onClick={() => setDlg({ k: 'produto', catalogo: true })}>＋ Novo produto</button>
          </div>
        </header>
        <div className="cat-filtros">
          <span className="rm-seg" role="group" aria-label="O que ver">{[['produtos', `Produtos (${d.produtos.length})`], ['compras', `Compras (${d.compras.length})`]].map(([k, n]) => <button key={k} type="button" className={aba === k ? 'on' : ''} aria-pressed={aba === k} onClick={() => setAba(k)}>{n}</button>)}</span>
          <select aria-label="Sistema" value={sistema} onChange={e => setSistema(e.target.value)}><option value="">Todos os sistemas</option>{FERRAMENTAS.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}</select>
          <input type="search" aria-label="Buscar" placeholder={aba === 'produtos' ? 'Buscar produto' : 'Buscar pessoa, produto ou código'} value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        {erro && <p className="rm-notice" role="alert">{erro} <button type="button" aria-label="Fechar aviso" onClick={() => setErro('')}>×</button></p>}

        {aba === 'produtos' && <>
          {!produtos.length && <p className="cat-vazio">{d.produtos.length ? 'Nenhum produto encontrado.' : 'Nenhum produto ainda. Crie o primeiro em “Novo produto”.'}</p>}
          <div className="cat-prods">{produtos.map(p => { const v = precoDe(p); return (
            <section key={p.id} aria-label={p.titulo} className={p.ativo ? '' : 'off'}>
              <header><i className={`cat-tag ${p.sistema}`}>{onde(p)}</i><i className="cat-tag">{TIPOS_PRODUTO[tipoDe(p.sistema)]}</i><i className={`cmp-sit ${p.ativo ? 'ok' : 'bad'}`}>{p.ativo ? 'À venda' : 'Inativo'}</i></header>
              <h2>{p.titulo}</h2>{p.resumo && <p>{p.resumo}</p>}
              {p.caracteristicas.length > 0 && <ul>{p.caracteristicas.slice(0, 5).map((c, i) => <li key={i}>{c.valor ? <><b>{c.nome}:</b> {c.valor}</> : c.nome}</li>)}{p.caracteristicas.length > 5 && <li>e mais {p.caracteristicas.length - 5}</li>}</ul>}
              <div className="cat-preco">{v.vale && <s>{reais(v.cheio)}</s>} <strong>{p.preco ? reais(v.final) : 'Sem valor'}</strong><small>{acessoTexto(p.acesso_dias)} · {plural(p.vendas, 'compra ativa', 'compras ativas')}</small></div>
              <footer>
                <button type="button" className="rm-btn" disabled={busy} aria-label={`Editar ${p.titulo}`} onClick={() => editar(p)}>Editar</button>
                <button type="button" className="rm-btn" disabled={busy} aria-label={`${p.ativo ? 'Desativar' : 'Ativar'} ${p.titulo}`} onClick={() => rodar(() => call(`${API}/${p.id}`, 'PATCH', form({ ativo: !p.ativo })))}>{p.ativo ? 'Desativar' : 'Ativar'}</button>
                <button type="button" className="rm-btn" disabled={busy} aria-label={`Clonar ${p.titulo}`} onClick={() => rodar(() => call(`${API}/${p.id}/clonar`, 'POST'))}>Clonar</button>
                <button type="button" className="rm-btn" disabled={busy} aria-label={`Excluir ${p.titulo}`} onClick={() => setDlg({ k: 'excluir', p })}>Excluir</button>
              </footer>
            </section>); })}</div>
        </>}

        {aba === 'compras' && <>
          {!compras.length && <p className="cat-vazio">{d.compras.length ? 'Nenhuma compra encontrada.' : 'Nenhuma compra registrada ainda.'}</p>}
          {compras.length > 0 && <div className="cat-tab"><table>
            <thead><tr><th>Quem comprou</th><th>Produto</th><th>Quando</th><th>Validade</th><th>Valor</th><th>Situação</th><th aria-label="Ações" /></tr></thead>
            <tbody>{compras.map(c => { const [s, cor] = situacaoDa(c); return (
              <tr key={c.id}>
                <td><b>{c.comprador}</b><small>{c.email}{!c.user_id && ' · conta excluída'}</small></td>
                <td>{c.produto}<small>{onde(c)} · {TIPOS_PRODUTO[c.tipo]}{c.transacao && ` · código ${c.transacao}`}</small></td>
                <td>{diaBR(c.comprado_em)}</td><td>{validadeDa(c)}</td><td>{reais(c.valor)}</td><td><i className={`cmp-sit ${cor}`}>{s}</i></td>
                <td className="cat-ac">
                  <button type="button" className="rm-btn" disabled={busy} aria-label={`Mudar a validade da compra de ${c.comprador}`} onClick={() => setDlg({ k: 'validade', c })}>Validade</button>
                  {c.ativo ? <button type="button" className="rm-btn" disabled={busy} aria-label={`Cancelar a compra de ${c.comprador}`} onClick={() => setDlg({ k: 'cancelar', c })}>Cancelar</button>
                    : <button type="button" className="rm-btn" disabled={busy} aria-label={`Reativar a compra de ${c.comprador}`} onClick={() => rodar(() => reativar(c))}>Reativar</button>}
                </td>
              </tr>); })}</tbody>
          </table></div>}
        </>}
      </div></main>

      {/* as janelas são as mesmas da Academy: a moldura leva as cores dela, no tema claro */}
      {dlg && <div className="mb-app cat-janela" data-tema="claro">
        {dlg.k === 'produto' && <ProdutoModal id={dlg.id} area={dlg.area} cursos={dlg.cursos} catalogo={dlg.catalogo} onSalvo={salvo} onClose={() => setDlg(null)} />}
        {dlg.k === 'compra' && <RegistrarCompra pessoas={dlg.pessoas} produtos={d.produtos} onSalvo={() => { setAba('compras'); salvo(); }} onClose={() => setDlg(null)} />}
        {dlg.k === 'validade' && <ValidadeModal c={dlg.c} onSalvo={salvo} onClose={() => setDlg(null)} />}
        {dlg.k === 'cancelar' && <CancelarCompra c={dlg.c} onSalvo={ler} onClose={() => setDlg(null)} />}
        {dlg.k === 'excluir' && <Confirm title={`Excluir “${dlg.p.titulo}”?`} onConfirm={async () => { await call(`${API}/${dlg.p.id}`, 'DELETE'); await ler(); }} onClose={() => setDlg(null)} text="Apaga o produto e as capas dele, e ele some das landing pages. As compras já feitas e o acesso de quem comprou continuam. Para só tirar da venda, use Desativar." />}
      </div>}
      {dbOpen && <DbViewer onClose={() => setDbOpen(false)} />}
    </div>
  );
}
