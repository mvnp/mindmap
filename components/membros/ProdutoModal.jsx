'use client';
// Cadastro de produto: o que libera (cursos, na Academy; uma ferramenta, no Catalog), características, preço, oferta, links, prazo de acesso e as capas de divulgação. Textos e capas podem vir de um curso.
import { useCallback, useEffect, useRef, useState } from 'react';
import { IMAGENS, MAX, TIPOS_CURSO, acessoTexto, centavosDe, diaBR, hoje, precoDe, produtoNoForm, reais } from '@/lib/membros-core';
import { call } from '../api';
import { VoiceField } from '../Voice';
import AiField from '../roadmap/AiField';
import { Modal } from '../roadmap/Modals';
import Capa from './Capa';
import { MAX_ARQ, tagsTexto } from './ItemModal';
import { FERRAMENTAS } from '@/lib/ferramentas';
import { useMembros } from './Shell';

const VAZIO = { titulo: '', resumo: '', descricao: '', hashtags: '', cursos: [], preco: '', desconto_tipo: 'percentual', desconto: '', oferta_fim: '', condicao: '', checkout: '', landing: '', acesso_dias: 0, garantia_dias: '', selo: '', caracteristicas: [], ativo: 1 };
const SISTEMAS = FERRAMENTAS.filter(s => s.id !== 'membros');
const PRAZOS = [0, 30, 90, 180, 365, 730], API = '/api/membros/itens/produto';

// p: { id?, area? (do produto novo), curso? (id do curso que vira produto), cursos: todos os da Academy, catalogo? (produto do Catalog: libera uma ferramenta), onSalvo, onClose }
export default function ProdutoModal(p) {
  const [x, setX] = useState(p.id ? null : VAZIO), [erro, setErro] = useState('');
  useEffect(() => { if (p.id) call(`${API}/${p.id}`).then(setX, e => setErro(e.message)); }, [p.id]);
  if (!x) return <Modal title="Editar produto" onClose={p.onClose} wide className="mb-modal"><p className={erro ? 'warn' : 'ct-hint'} role={erro ? 'alert' : undefined}>{erro || 'Carregando…'}</p></Modal>;
  return <Formulario x={x} {...p} />;
}

function Formulario({ x, id, area, curso, cursos = [], catalogo, onSalvo, onClose }) {
  const [f, setF] = useState(() => (id ? { ...produtoNoForm(x), hashtags: tagsTexto(x.hashtags), ...(catalogo && { sistema: x.sistema }) } : { ...VAZIO, ...(catalogo && { sistema: '' }), cursos: curso ? [curso] : [] }));
  const [capas, setCapas] = useState({});   // undefined = como está · null = tirar · File = nova · { reusar: id } = a do curso
  const [outro, setOutro] = useState(!PRAZOS.includes(x.acesso_dias)), [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sair, setSair] = useState(false), mudou = useRef(false);
  const muda = d => { mudou.current = true; setF(o => ({ ...o, ...d })); }, set = k => v => muda({ [k]: v });
  const fechar = () => (mudou.current ? setSair(true) : onClose());

  // só preenche o que está vazio: nada que já foi escrito se perde
  const aproveitar = useCallback(async cid => {
    setNota('');
    try {
      const c = await call(`/api/membros/itens/curso/${cid}`), tem = Object.keys(IMAGENS).filter(k => c[k]);
      mudou.current = true;
      setF(o => ({ ...o, titulo: o.titulo || c.titulo, resumo: o.resumo || c.resumo, descricao: o.descricao || c.descricao, hashtags: o.hashtags || tagsTexto(c.hashtags) }));
      setCapas(o => ({ ...o, ...Object.fromEntries(tem.filter(k => (o[k] === undefined ? !x[k] : o[k] === null)).map(k => [k, { reusar: c[k].id }])) }));
      const falta = Object.keys(IMAGENS).filter(k => !c[k]).map(k => IMAGENS[k][0]);
      setNota(`Preenchi o que estava vazio com os dados de “${c.titulo}”.${falta.length ? ` Esse curso ainda não tem: ${falta.join(', ')}.` : ''}`);
    } catch (e) { setErr(e.message); }
  }, [x]);
  useEffect(() => { if (curso && !id) aproveitar(curso); }, [curso, id, aproveitar]);

  // o assistente de IA lê e preenche este formulário
  const formulario = useMembros()?.formulario, ponte = useRef();   // no Catalog não há assistente
  useEffect(() => {
    ponte.current = { valores: () => f, aplicar: (d, salvo) => {
      const c = { ...d }, emReais = n => String(n).replace('.', ',');
      if (Array.isArray(c.hashtags)) c.hashtags = tagsTexto(c.hashtags);
      for (const k of ['preco', 'desconto']) if (typeof c[k] === 'number') c[k] = emReais(c[k]);
      if ('ativo' in c) c.ativo = c.ativo ? 1 : 0;
      if (/^\d{4}-\d{2}-\d{2}$/.test(c.oferta_fim || '')) c.oferta_fim += 'T23:59';
      if ('acesso_dias' in c) setOutro(!PRAZOS.includes(Number(c.acesso_dias)));
      if (salvo) setF(o => ({ ...o, ...c })); else muda(c);
    } };
  });
  useEffect(() => {
    if (!formulario) return;
    const eu = formulario.current = { nivel: 'produto', id, valores: () => ponte.current.valores(), aplicar: (...a) => ponte.current.aplicar(...a) };
    return () => { if (formulario.current === eu) formulario.current = null; };
  }, [formulario, id]);

  const ai = { url: '/api/membros/sugerir', semPesquisa: true, call, extra: { nivel: 'produto' },
    contexto: () => ({ 'Título': f.titulo, Resumo: f.resumo, 'Descrição': f.descricao, Hashtags: f.hashtags, 'Características': f.caracteristicas.map(c => [c.nome, c.valor].filter(Boolean).join(': ')).join('\n'), ...(catalogo && { 'O que o produto libera': f.sistema && `acesso à ferramenta ${SISTEMAS.find(s => s.id === f.sistema).nome}` }), 'Cursos que o produto libera': cursos.filter(c => f.cursos.includes(c.id)).map(c => [c.titulo, c.resumo].filter(Boolean).join(': ')).join('\n') }) };
  const campo = (k, rotulo, extra) => <label>{rotulo}<AiField ai={ai} campo={k} disabled={busy} maxLength={MAX[k]} value={f[k]} onChange={set(k)} {...extra} /></label>;
  const simples = (k, rotulo, extra, dica) => <label>{rotulo}<VoiceField disabled={busy} value={f[k]} onChange={set(k)} {...extra} />{dica && <small>{dica}</small>}</label>;
  const entrada = (k, rotulo, extra, dica) => <label>{rotulo}<input disabled={busy} value={f[k]} onChange={e => set(k)(e.target.value)} {...extra} />{dica && <small>{dica}</small>}</label>;
  const caract = (i, d) => set('caracteristicas')(d ? f.caracteristicas.map((c, j) => (j === i ? { ...c, ...d } : c)) : f.caracteristicas.filter((c, j) => j !== i));
  const alternar = c => set('cursos')(f.cursos.includes(c) ? f.cursos.filter(y => y !== c) : [...f.cursos, c]);
  const trocarCapa = (k, v) => { mudou.current = true; setErr(''); if (v?.size > MAX_ARQ) return setErr(`“${v.name}” passa de 25 MB.`); setCapas(c => ({ ...c, [k]: v })); };

  // conta ao vivo, com a mesma regra que o aluno vê
  const preco = centavosDe(f.preco), pct = f.desconto_tipo === 'percentual', desconto = pct ? Number(String(f.desconto).replace('%', '')) : centavosDe(f.desconto), temDesconto = desconto > 0;
  const v = preco > 0 ? precoDe({ preco, desconto_tipo: f.desconto_tipo, desconto: temDesconto ? desconto : 0, oferta_fim: f.oferta_fim }) : null;
  const resumo = preco === null ? 'Valor não reconhecido: escreva como 497,00.' : !preco ? '' : temDesconto && (pct ? desconto > 99 : desconto >= preco) ? 'O desconto precisa ser menor que o valor.'
    : !temDesconto ? `O aluno vê ${reais(preco)}.` : v.venceu ? `A oferta já terminou: o aluno vê ${reais(preco)}, o valor cheio.` : `O aluno vê de ${reais(preco)} por ${reais(v.final)}${f.oferta_fim ? ` até ${diaBR(f.oferta_fim)} às ${f.oferta_fim.slice(11)}; depois, ${reais(preco)}` : ', sem data para acabar'}.`;

  const salvar = async () => {
    setErr(''); setBusy(true);
    try {
      const fd = new FormData(), k = Object.keys(IMAGENS);
      fd.append('dados', JSON.stringify({ ...f, ...(id || catalogo ? {} : { area }), oferta_fim: temDesconto ? f.oferta_fim : '', tirar: k.filter(p => capas[p] === null), reusar: Object.fromEntries(k.filter(p => capas[p]?.reusar).map(p => [p, capas[p].reusar])) }));
      for (const p of k) if (capas[p] instanceof File) fd.append(p, capas[p], capas[p].name);
      onSalvo(await call(id ? `${API}/${id}` : API, id ? 'PATCH' : 'POST', fd));
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <Modal title={id ? 'Editar produto' : 'Novo produto'} onClose={fechar} busy={busy} wide className="mb-modal">
      <div className="rm-form mb-form" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => { if (e.dataTransfer.files.length) e.preventDefault(); }}>
        {catalogo && <label>Sistema que este produto libera<select required autoFocus={!id} disabled={busy} value={f.sistema} onChange={e => set('sistema')(e.target.value)}><option value="" disabled>Escolha o sistema</option>{SISTEMAS.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select><small>Tipo: software. Quem compra ganha o acesso na própria conta. Cursos são vendidos em Produtos, dentro da Academy.</small></label>}
        {!catalogo && <div className="rm-lbl" role="group" aria-label="Cursos e mentorias que este produto libera"><span>Cursos e mentorias que este produto libera</span>
          {!cursos.length && <small>Nenhum curso cadastrado ainda. Crie um em Início, no modo Editar.</small>}
          <div className="mb-escolha">{cursos.map(c => { const on = f.cursos.includes(c.id); return (
            <div key={c.id} className={on ? 'on' : ''}><label><input type="checkbox" checked={on} disabled={busy} onChange={() => alternar(c.id)} /><span>{c.titulo}<small>{TIPOS_CURSO[c.tipo]}</small></span></label>
              {on && <button type="button" disabled={busy} aria-label={`Aproveitar textos e capas de ${c.titulo}`} onClick={() => aproveitar(c.id)}>Aproveitar textos e capas</button>}</div>); })}</div>
          {nota && <small role="status">{nota}</small>}
        </div>}

        {campo('titulo', 'Título', { autoFocus: !id && !curso && !catalogo, placeholder: catalogo ? 'Ex.: Kanban para equipes' : 'Ex.: Formação completa em Atendimento' })}
        {campo('resumo', 'Resumo', { multiline: true, rows: 2, placeholder: 'A promessa da oferta, em uma ou duas frases' })}
        {campo('descricao', 'Descrição', { multiline: true, rows: 4, placeholder: 'O que está incluído, para quem é e o que a pessoa leva' })}
        {campo('hashtags', <span>Hashtags <small>separe com espaço, até {MAX.hashtags}</small></span>, { maxLength: 500, placeholder: '#atendimento #vendas' })}

        <div className="rm-lbl mb-carac" role="group" aria-label="Características"><span>Características <small>o que o produto entrega, em pares</small></span>
          {f.caracteristicas.map((c, i) => <div key={i}><input aria-label={`Característica ${i + 1}`} maxLength={MAX.caracteristica} disabled={busy} value={c.nome} placeholder={catalogo ? 'Quadros' : 'Carga horária'} onChange={e => caract(i, { nome: e.target.value })} /><input aria-label={`Valor da característica ${i + 1}`} maxLength={MAX.caracteristica_valor} disabled={busy} value={c.valor} placeholder={catalogo ? 'ilimitados' : '40 horas'} onChange={e => caract(i, { valor: e.target.value })} /><button type="button" disabled={busy} aria-label={`Tirar a característica ${i + 1}`} title="Tirar" onClick={() => caract(i)}>×</button></div>)}
          {f.caracteristicas.length < MAX.caracteristicas && <button type="button" className="mb-carac-n" disabled={busy} onClick={() => set('caracteristicas')([...f.caracteristicas, { nome: '', valor: '' }])}>＋ Adicionar característica</button>}
        </div>

        <div className="mb-cols3">
          {entrada('preco', 'Valor (R$)', { inputMode: 'decimal', maxLength: 16, placeholder: '497,00' })}
          <label>Desconto<span className="mb-desc"><input aria-label="Desconto" inputMode="decimal" maxLength={16} disabled={busy} value={f.desconto} placeholder={pct ? '40' : '200,00'} onChange={e => set('desconto')(e.target.value)} />
            <select aria-label="Tipo de desconto" disabled={busy} value={f.desconto_tipo} onChange={e => muda({ desconto_tipo: e.target.value, desconto: '' })}><option value="percentual">%</option><option value="valor">R$</option></select></span></label>
          {entrada('oferta_fim', 'Fim da oferta', { type: 'datetime-local', disabled: busy || !temDesconto, min: `${hoje()}T00:00` }, temDesconto ? 'Horário de Brasília' : 'Informe o desconto antes')}
        </div>
        {resumo && <p className="ct-hint" role="status">{resumo}</p>}
        {simples('condicao', 'Condição de pagamento', { maxLength: MAX.condicao, placeholder: 'ou 12x de R$ 29,70' }, 'Opcional. Aparece embaixo do preço e sai junto com o desconto, quando a oferta termina.')}

        {simples('checkout', 'Link do checkout', { maxLength: MAX.link, inputMode: 'url', placeholder: 'https://pay…' }, 'Botão “Comprar”. O valor cobrado é o que está na plataforma: ao mudar o preço ou a oferta aqui, mude lá também.')}
        {simples('landing', 'Link da landing page', { maxLength: MAX.link, inputMode: 'url', placeholder: 'https://…' }, 'Opcional. Botão “Saiba mais”.')}

        <div className="mb-cols3">
          <label>Acesso<select disabled={busy} value={outro ? 'outro' : f.acesso_dias} onChange={e => { const o = e.target.value === 'outro'; setOutro(o); if (!o) set('acesso_dias')(Number(e.target.value)); }}>{PRAZOS.map(d => <option key={d} value={d}>{acessoTexto(d).replace(/^Acesso (por )?/, '').replace(/^./, l => l.toUpperCase())}</option>)}<option value="outro">Outro prazo</option></select>
            {outro && <input type="number" min={1} max={3650} aria-label="Prazo de acesso em dias" disabled={busy} value={f.acesso_dias || ''} placeholder="Dias" onChange={e => set('acesso_dias')(e.target.value)} />}<small>Conta a partir da liberação</small></label>
          {entrada('garantia_dias', 'Garantia (dias)', { type: 'number', min: 0, max: 365, placeholder: '7' }, 'Em branco, não aparece')}
          {simples('selo', 'Selo', { maxLength: MAX.selo, placeholder: 'Mais vendido' }, 'Opcional, sobre a capa')}
        </div>

        <div className="mb-capas">{Object.entries(IMAGENS).map(([k, [nome, prop, px, uso]]) => <Capa key={k} titulo={nome} dica={`${uso}. Ideal: ${px} px.`} prop={prop} salva={x[k]} nova={capas[k]} disabled={busy} onChange={v => trocarCapa(k, v)} />)}</div>
        <label className="mb-ativo"><input type="checkbox" checked={!!f.ativo} disabled={busy} onChange={e => set('ativo')(e.target.checked ? 1 : 0)} /><span>Ativo<small>À venda. Inativo, some para quem ainda não comprou; quem já tem o acesso continua com ele.</small></span></label>
      </div>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="modal-actions">
        {sair ? <><span className="msg bad">Sair sem salvar as alterações?</span><button type="button" autoFocus onClick={() => setSair(false)}>Continuar editando</button><button type="button" className="danger" onClick={onClose}>Descartar</button></>
          : <><button type="button" disabled={busy} onClick={fechar}>Cancelar</button><button type="button" className="primary" disabled={busy || !f.titulo.trim() || (catalogo && !f.sistema)} onClick={salvar}>{busy ? 'Salvando…' : 'Salvar'}</button></>}
      </div>
    </Modal>
  );
}
