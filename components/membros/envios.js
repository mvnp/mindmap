'use client';
// Fila de envio de vídeos para a Bunny. Mora fora das telas: continua ao navegar pela Academy e só para se a página for fechada ou recarregada.
import { useSyncExternalStore } from 'react';
import { EXT_VIDEO, MAX_VIDEO } from '@/lib/membros-core';
import { call } from '../api';

export const SIMULTANEOS = 5, API = '/api/membros/videos';
export const ACEITA = `video/*,${EXT_VIDEO.map(e => `.${e}`).join(',')}`;
// estado: fila → preparando → enviando → feito | erro
const ATIVO = new Set(['fila', 'preparando', 'enviando']);
let itens = [], seq = 0, aviso = 0;
const ouvintes = new Set(), vazio = [];
const mudou = () => { itens = [...itens]; ouvintes.forEach(f => f()); };
// o progresso chega dezenas de vezes por segundo: a tela redesenha 4
const mudouLogo = () => { aviso ||= setTimeout(() => { aviso = 0; mudou(); }, 250); };
const ouvir = f => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const useEnvios = () => useSyncExternalStore(ouvir, () => itens, () => vazio);

export function resumo(l) {
  const a = l.filter(x => ATIVO.has(x.estado)), conta = l.filter(x => x.estado !== 'erro'), soma = k => conta.reduce((s, x) => s + x[k], 0), total = soma('tamanho'), enviado = soma('enviado'), vel = a.reduce((s, x) => s + x.vel, 0);
  return { ativos: a.length, feitos: l.filter(x => x.estado === 'feito').length, erros: l.filter(x => x.estado === 'erro').length, n: l.length, total, enviado, vel, pct: total ? Math.min(a.length ? 99 : 100, Math.floor(enviado / total * 100)) : 0, falta: vel > 0 ? (total - enviado) / vel : null };
}

/* ---------- não fechar a página ---------- */
// o texto da pergunta é do navegador; o nosso aviso fica na tela
const segurar = e => { e.preventDefault(); e.returnValue = ''; };
let segurando = false;
function trava() { const quer = itens.some(x => ATIVO.has(x.estado)); if (quer === segurando) return; segurando = quer; window[quer ? 'addEventListener' : 'removeEventListener']('beforeunload', segurar); }
if (typeof window !== 'undefined') window.addEventListener('online', () => { for (const x of itens) if (x.estado === 'erro' && x.rede) repetir(x.k); });

/* ---------- a fila ---------- */
// segundos do vídeo, lidos do próprio arquivo; 0 = este navegador não abre o formato (a Bunny informa depois de converter)
const medir = file => new Promise(fim => {
  const v = document.createElement('video'), url = URL.createObjectURL(file), sair = s => { clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); fim(Number.isFinite(s) ? Math.round(s) : 0); }, t = setTimeout(() => sair(0), 8000);
  v.preload = 'metadata'; v.onloadedmetadata = () => { v.onerror = null; sair(v.duration); }; v.onerror = () => sair(0); v.src = url;
});
const vivo = x => itens.includes(x);
function bomba() {
  trava();
  const livres = SIMULTANEOS - itens.filter(x => x.estado === 'enviando' || (x.estado === 'preparando' && !x.cadastrando)).length;
  itens.filter(x => x.estado === 'fila').slice(0, Math.max(0, livres)).forEach(enviar);
}
const falhou = (x, e, rede) => { if (!vivo(x)) return; Object.assign(x, { estado: 'erro', erro: e, rede: !!rede, vel: 0, tus: null }); mudou(); bomba(); };

// cria o vídeo na biblioteca (ou pega uma assinatura nova para o que já existe)
async function preparar(x) {
  if (x.video) return call(`${API}/${x.video}/envio`, 'POST');
  const duracao = await medir(x.file);
  if (!vivo(x)) return null;
  const r = await call(API, 'POST', { ...x.destino, arquivo: x.nome, tamanho: x.tamanho, duracao });
  if (!vivo(x)) { call(`${API}/${r.id}`, 'DELETE').catch(() => {}); return null; }   // cancelado enquanto era criado
  Object.assign(x, { video: r.id, link: r.link, duracao: r.duracao }); mudou();
  return r;
}
async function enviar(x) {
  x.estado = 'preparando'; x.erro = ''; mudou();
  try {
    const r = x.pronta || await preparar(x); x.pronta = null; if (!r) return bomba();
    const tus = await import('tus-js-client'); if (!vivo(x)) return;
    let base = null, marca = performance.now();
    const t = new tus.Upload(x.file, {
      endpoint: r.envio.endpoint, headers: r.envio.headers, metadata: { filetype: x.file.type || 'video/mp4', title: r.titulo },
      retryDelays: [0, 3000, 5000, 10000, 20000, 60000, 60000], removeFingerprintOnSuccess: true,
      fingerprint: async () => `mm-video-${r.id}-${x.tamanho}`,   // de qual vídeo é o pedaço já enviado, para continuar mesmo depois de fechar a página
      onProgress: n => {
        const agora = performance.now(); base ??= n;
        if (agora - marca > 1000) { const v = Math.max(0, n - base) / (agora - marca) * 1000; x.vel = x.vel ? x.vel * 0.7 + v * 0.3 : v; base = n; marca = agora; }
        x.enviado = n; mudouLogo();
      },
      onSuccess: async () => {
        Object.assign(x, { enviado: x.tamanho, vel: 0, tus: null });
        await call(`${API}/${r.id}/concluir`, 'POST').catch(() => {});   // se este aviso se perder, o servidor descobre sozinho
        if (vivo(x)) { x.estado = 'feito'; mudou(); } bomba();
      },
      onError: e => { const s = e.originalResponse?.getStatus(); falhou(x, s ? `A Bunny recusou o envio (erro ${s}).` : 'A conexão caiu. O envio continua de onde parou.', !s); },
    });
    const antes = await t.findPreviousUploads(); if (!vivo(x)) return;
    if (antes[0]) t.resumeFromPreviousUpload(antes[0]);
    x.tus = t; x.estado = 'enviando'; mudou(); t.start();
  } catch (e) { falhou(x, e.message, /conex/i.test(e.message)); }
}

// destino: { area, curso? }, { modulo } ou { substitui } · continua: { id, link } de um envio interrompido · ja: cria o vídeo na hora, sem esperar a vez na fila, porque a aula precisa do link para ser salva
// → { chaves, recusados: [frases] }
export function adicionar(arquivos, destino, { continua = () => null, ja = false, base = '/membros' } = {}) {
  const chaves = [], recusados = [];
  for (const file of arquivos) {
    const igual = itens.find(x => x.estado !== 'feito' && x.nome === file.name && x.tamanho === file.size && x.file.lastModified === file.lastModified && JSON.stringify(x.destino) === JSON.stringify(destino));
    if (!EXT_VIDEO.includes(file.name.split('.').pop().toLowerCase())) { recusados.push(`“${file.name}” não é um vídeo aceito.`); continue; }
    if (!file.size || file.size > MAX_VIDEO) { recusados.push(`“${file.name}” está vazio ou passa de 230 GB.`); continue; }
    if (igual) { chaves.push(igual.k); if (igual.estado === 'erro') repetir(igual.k); continue; }
    const c = continua(file), x = { k: ++seq, file, nome: file.name, tamanho: file.size, destino, base, video: c?.id ?? null, link: c?.link ?? null, duracao: 0, estado: 'fila', enviado: 0, vel: 0, erro: '', rede: false, tus: null, pronta: null };
    itens.push(x); chaves.push(x.k);
    if (ja) { Object.assign(x, { estado: 'preparando', cadastrando: true }); preparar(x).then(r => { x.cadastrando = false; if (!r) return; x.pronta = r; x.estado = 'fila'; mudou(); bomba(); }, e => { x.cadastrando = false; falhou(x, e.message); }); }
  }
  mudou(); bomba();
  return { chaves, recusados };
}
export function repetir(k) { const x = itens.find(y => y.k === k); if (x?.estado === 'erro') { x.estado = 'fila'; x.erro = ''; mudou(); bomba(); } }
// para o envio e apaga o que já tinha subido
export async function cancelar(k) {
  const x = itens.find(y => y.k === k); if (!x) return;
  itens = itens.filter(y => y !== x); mudou(); bomba();
  await x.tus?.abort().catch(() => {});
  if (x.video && x.estado !== 'feito') await call(`${API}/${x.video}?emUso=1`, 'DELETE').catch(() => {});
}
export const limpar = () => { itens = itens.filter(x => x.estado !== 'feito'); mudou(); };
// o vídeo saiu da biblioteca: tira da fila também
export const esquecer = id => { for (const x of itens.filter(y => y.video === id)) x.tus?.abort().catch(() => {}); itens = itens.filter(y => y.video !== id); mudou(); bomba(); };
