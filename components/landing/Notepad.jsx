'use client';
// Notepad flutuante da landing page: anotações (que a IA lê), requisitos com as notas e o HTML por seção. Arrasta pelo topo e lembra onde ficou.
import { useEffect, useRef, useState } from 'react';
import { GRUPOS } from '@/lib/landing-core';
import { call } from '../api';
import { VoiceField } from '../Voice';
import { DirectivesPanel, ListaModal } from '../roadmap/Directives';
import { API, contextoDe, iaDe } from './Modais';

const REQUISITOS = {
  grupos: GRUPOS, chave: 'requisito_id', campo: 'requisito', um: 'requisito', nomeDe: 'Nome do requisito', rotulo: 'Requisitos', Rotulo: 'Requisito', editar: 'Editar os requisitos desta página', mudou: 'A página mudou depois da avaliação.', avaliados: (n, t) => `${n} de ${t} requisitos avaliados.`,
  avaliar: 'Avalie a página em todos os requisitos.', aplicar: r => `Melhore a página no requisito "${r.nome}" aplicando a sugestão da avaliação, sem piorar os outros, e reavalie.`, dicaAplicar: 'Pede à IA para aplicar esta sugestão na página',
};
const LUGAR = 'mm:lp:notepad';

function Codigo({ pagina, busy, onPagina }) {
  const [qual, setQual] = useState('css'), s = pagina.secoes.find(x => String(x.id) === qual), salvo = s ? s.html : pagina.css;
  const [txt, setTxt] = useState(salvo), [st, setSt] = useState(''), base = useRef(salvo);
  // a página mudou por fora (IA, versão): acompanha, a não ser que haja edição sua ainda não salva
  useEffect(() => { setTxt(t => (t === base.current ? salvo : t)); base.current = salvo; }, [salvo]);
  const mudou = txt !== salvo, trocar = v => { if (mudou && !window.confirm('Descartar as mudanças que você não salvou neste código?')) return; const n = pagina.secoes.find(x => String(x.id) === v), t = n ? n.html : pagina.css; base.current = t; setQual(n ? v : 'css'); setTxt(t); setSt(''); };
  const salvar = async () => {
    setSt('Salvando…');
    try {
      await call(`${API}/${pagina.id}/versoes`, 'POST', { rotulo: `Antes de editar o código: ${s ? s.nome : 'estilo'}` });
      const p = s ? await call(`${API}/${pagina.id}/secoes/${s.id}`, 'PATCH', { html: txt }) : await call(`${API}/${pagina.id}`, 'PATCH', { css: txt }), novo = s ? p.secoes.find(x => x.id === s.id).html : p.css;
      base.current = novo; setTxt(novo); onPagina(p, s && p.secoes.find(x => x.id === s.id).ancora); setSt('Salvo ✓');
    } catch (e) { setSt(`Não salvou: ${e.message}`); }
  };
  // o documento completo, como será publicado
  const documento = async () => { const r = await fetch(`/landing-pages/${pagina.id}/previa`); if (!r.ok) throw new Error('não consegui ler a página'); return r.text(); };
  const copiar = async () => { try { await navigator.clipboard.writeText(await documento()); setSt('HTML completo copiado ✓'); } catch { setSt('Não foi possível copiar.'); } };
  const baixar = async () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await documento()], { type: 'text/html' })); a.download = `${pagina.slug}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (e) { setSt(e.message); } };
  return (
    <div className="lp-cod">
      <select value={s ? qual : 'css'} aria-label="Parte do código" onChange={e => trocar(e.target.value)}><option value="css">Estilo (CSS) da página</option>{pagina.secoes.map(x => <option key={x.id} value={x.id}>{x.nome}{x.ativo ? '' : ' (oculta)'}</option>)}</select>
      <textarea value={txt} spellCheck={false} disabled={busy} aria-label="Código" placeholder={s ? 'Esta seção ainda está vazia.' : 'O estilo ainda está vazio.'} onChange={e => { setTxt(e.target.value); setSt(''); }} />
      <div className="lp-cod-f"><span role="status">{st || (mudou ? 'Alterações não salvas' : '')}</span><button type="button" className="rm-btn" onClick={copiar}>Copiar tudo</button><button type="button" className="rm-btn" onClick={baixar}>Baixar .html</button><button type="button" className="rm-btn red" disabled={busy || !mudou} onClick={salvar}>Salvar</button></div>
    </div>
  );
}

// anot: { texto, estado, mudar(texto) } · ask(texto) envia um pedido à IA
export default function Notepad({ pagina, anot, busy, ask, onPagina, onClose }) {
  const [aba, setAba] = useState('anotacoes'), [editar, setEditar] = useState(false), box = useRef(null), vazio = !pagina.secoes.some(s => s.ativo && s.html);
  const [lugar, setLugar] = useState(() => { try { return JSON.parse(localStorage.getItem(LUGAR)); } catch { return null; } });   // { x, y }; nulo = canto padrão
  const caber = ({ x, y }) => { const r = box.current.getBoundingClientRect(); return { x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - r.width - 8)), y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - 60)) }; };
  useEffect(() => { const f = () => setLugar(l => l && caber(l)); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const arrastar = e => {
    if (e.button || e.target.closest('button')) return;
    const r = box.current.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, alca = e.currentTarget; let fim = null; alca.setPointerCapture(e.pointerId);
    const move = ev => { fim = caber({ x: ev.clientX - dx, y: ev.clientY - dy }); setLugar(fim); };
    const solta = () => { alca.removeEventListener('pointermove', move); alca.removeEventListener('pointerup', solta); alca.removeEventListener('pointercancel', solta); if (fim) try { localStorage.setItem(LUGAR, JSON.stringify(fim)); } catch {} };
    alca.addEventListener('pointermove', move); alca.addEventListener('pointerup', solta); alca.addEventListener('pointercancel', solta);
  };
  return (
    <section ref={box} className="lp-np ui" aria-label="Notepad" style={lugar ? { left: lugar.x, top: lugar.y, right: 'auto', bottom: 'auto' } : undefined} onKeyDown={e => { if (e.key === 'Escape' && !editar) onClose(); }}>
      <header onPointerDown={arrastar} title="Arraste para mudar de lugar"><b>Notepad</b><button type="button" className="ct-x" aria-label="Fechar o notepad" title="Fechar" onClick={onClose}>×</button></header>
      <div className="rm-seg" role="tablist">{[['anotacoes', 'Anotações'], ['requisitos', `Requisitos${pagina.nota == null ? '' : ` · ${pagina.nota.toLocaleString('pt-BR')}`}`], ['html', 'HTML']].map(([id, nome]) => <button key={id} type="button" role="tab" aria-selected={aba === id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)}>{nome}</button>)}</div>
      <div className="lp-np-c">
        {aba === 'anotacoes' && <><VoiceField multiline value={anot.texto} maxLength={50000} disabled={busy} onChange={anot.mudar} aria-label="Anotações" placeholder="Instruções, ideias, dados e referências. A IA lê isto em todo pedido desta página." /><small className={anot.estado.startsWith('Não') ? 'rm-cheio' : undefined} role="status">{anot.estado || 'A IA lê estas anotações em todo pedido.'}</small></>}
        {aba === 'requisitos' && <DirectivesPanel tipo={REQUISITOS} item={pagina} diretivas={pagina.requisitos} busy={busy} vazio={vazio} ask={ask} onEdit={() => setEditar(true)} />}
        <div hidden={aba !== 'html'} className="lp-np-h"><Codigo pagina={pagina} busy={busy} onPagina={onPagina} /></div>
      </div>
      {editar && <ListaModal tipo={REQUISITOS} titulo="Requisitos desta página" inicial={pagina.requisitos} onClose={() => setEditar(false)} ai={iaDe(contextoDe(pagina))}
        dica="Valem só para esta página. O peso (1 a 5) define a posição no ranking e quanto o requisito conta na nota geral. Mudar o nome ou a descrição apaga a nota antiga daquele requisito."
        salvar={async b => onPagina(await call(`${API}/${pagina.id}/requisitos`, 'PUT', b))} />}
    </section>
  );
}
