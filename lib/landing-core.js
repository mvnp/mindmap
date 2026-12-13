// Landing pages: o que vale no servidor e no navegador (sem banco): seções, vídeo, requisitos, situações e endereço.
import { lerVideo } from './membros-core.js';

export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const MAX_PROMPT = 20000, MAX_SECAO = 120 * 1024, MAX_CSS = 120 * 1024, MAX_SECOES = 30;
export const SITUACOES = { rascunho: 'Rascunho', privada: 'Privada', publica: 'Pública' };

// as seções oferecidas no cadastro. dica: o que a IA deve entregar nela
export const SECOES = [
  { id: 'headline', nome: 'Headline', dica: 'Primeira dobra: promessa principal, subtítulo, botão de ação e, se houver, imagem.' },
  { id: 'vsl', nome: 'CTAVSL', dica: 'O vídeo da página em destaque, com o botão de ação abaixo dele. Já vem pronta: o player é <div data-lp-video></div>, e o botão é posto pelo sistema.' },
  { id: 'beneficios', nome: 'Benefícios', dica: 'O que a pessoa ganha, em blocos curtos: resultado primeiro, característica depois.' },
  { id: 'como-funciona', nome: 'Como funciona', dica: 'De 3 a 5 passos, do primeiro contato ao resultado.' },
  { id: 'depoimentos', nome: 'Depoimentos', dica: 'Relatos de clientes com nome e contexto. Só os fornecidos pelo usuário; sem eles, marcadores.' },
  { id: 'precos', nome: 'Tabela de preços', dica: 'Planos lado a lado, com o que inclui e um botão em cada. Só preços fornecidos; sem eles, marcadores.' },
  { id: 'sobre', nome: 'Quem somos', dica: 'Quem está por trás e por que confiar: história curta e credenciais reais.' },
  { id: 'faq', nome: 'Perguntas frequentes', dica: 'De 4 a 8 dúvidas que travam a decisão, com <details> e <summary>.' },
  { id: 'garantia', nome: 'Garantia', dica: 'Reduz o risco da decisão. Só a garantia informada pelo usuário; sem ela, marcador.' },
  { id: 'formulario', nome: 'Formulário de contato', dica: 'Poucos campos: nome, e-mail, telefone e o que for indispensável, com botão que diz o que acontece.' },
  { id: 'cta', nome: 'Chamada final', dica: 'Fecha a página: resume a promessa e repete a ação principal.' },
];
// o briefing da página, em modal próprio: [campo, nome, exemplo no campo vazio, linhas, o que é uma boa resposta (para o ✦)]. Só o que for preenchido vai para a IA
export const MAX_BRIEFING = 3000;
export const BRIEFING = [
  ['produto', 'Produto ou serviço', 'O que é, em uma frase', 1, 'O que é o produto ou serviço, em uma frase simples, sem adjetivos de propaganda.'],
  ['publico', 'Público', 'Quem compra, idade, profissão, momento de vida', 2, 'Quem compra: idade, profissão, momento de vida e o que já tentou. Um perfil concreto, não "todo mundo".'],
  ['problema', 'Problema', 'A dor, nas palavras que o cliente usa', 2, 'A dor do público nas palavras que ele mesmo usaria numa conversa, sem termos técnicos.'],
  ['oferta', 'Oferta', 'Preço, condições, bônus, garantia', 2, 'Preço, condições de pagamento, bônus e garantia, em tópicos. Só o que o usuário informou; o que faltar vira marcador.'],
  ['acao', 'Ação única desejada', 'Comprar, agendar, chamar no WhatsApp, deixar e-mail', 1, 'A única ação que o visitante deve tomar, começando por um verbo, com o link ou o número se houver.'],
  ['trafego', 'Origem do tráfego', 'Anúncio no Instagram, Google, e-mail, indicação', 1, 'De onde o visitante chega e o que ele já sabe da oferta quando abre a página.'],
  ['provas', 'Provas reais', 'Depoimentos, números, clientes, certificados, ou “nenhuma”', 3, 'Organize as provas que o usuário escreveu. Nunca acrescente nenhuma; sem provas, responda "nenhuma".'],
  ['objecoes', 'Objeções comuns', 'Por que as pessoas não compram', 2, 'Os motivos reais para não comprar, em tópicos curtos, na voz do cliente.'],
  ['marca', 'Marca', 'Cores, fontes, logo, tom de voz, páginas de referência', 2, 'Cores (com código hexadecimal se houver), fontes, logo, tom de voz e páginas de referência, em tópicos.'],
  ['plataforma', 'Onde vai rodar', 'HTML puro, Laravel, WordPress, construtor', 1, 'Onde a página será publicada: aqui mesmo, HTML puro, Laravel, WordPress ou um construtor, com alguma restrição se houver.'],
];
// o mínimo para a IA acertar de primeira. Faltando, a tela avisa, mas não impede de gerar
export const faltaNoBriefing = b => BRIEFING.filter(([k]) => ['produto', 'publico', 'acao'].includes(k) && !b?.[k]).map(([, nome]) => nome);
export const briefingCheio = b => BRIEFING.filter(([k]) => b?.[k]).length;
export const briefingTexto = b => BRIEFING.filter(([k]) => b?.[k]).map(([k, nome]) => `- ${nome}: ${b[k].replace(/\n/g, '\n  ')}`).join('\n');

// o pedido que cria a página. Vai com o prompt padrão, os dados da página e o briefing (components/landing/Envio.jsx mostra tudo)
export const GERAR = 'Construa a página completa: leia todos os anexos, defina o estilo, escreva todas as seções visíveis na ordem e avalie o resultado em todos os requisitos.';

export const tipoSecao = id => SECOES.find(s => s.id === id);

// vídeo da página: link do YouTube → { id, vertical (Shorts), link limpo }; null = não é um vídeo do YouTube
export function videoDe(link) {
  const v = link ? lerVideo(link) : null; if (v?.provedor !== 'youtube') return null;
  const vertical = /\/shorts\//i.test(link); return { id: v.id, vertical, link: `https://www.youtube.com/${vertical ? 'shorts/' : 'watch?v='}${v.id}` };
}
// a seção VSL nasce pronta, só com o player: marcar a seção e colar o link bastam, sem a IA
export const VSL_PRONTA = '<div class="lp-vsl-caixa">\n  <div data-lp-video></div>\n</div>';
// onde ele toca: <div data-lp-video>. O player é posto ali por lib/landing-render.js, então trocar o link não mexe no HTML
export const LUGAR_VIDEO = /<div\b[^>]*\sdata-lp-video\b[^>]*>/gi;
export const usaVideo = (secoes, vsl) => secoes.some(s => s.ativo && (s.html.search(LUGAR_VIDEO) >= 0 || (vsl?.hvsl && s.tipo === 'headline' && s.html)));

// produto do catálogo na página: <div data-lp-produto="ID">. O cartão é posto ali a cada visita por lib/landing-produtos.js, sempre com o preço de agora
export const LUGAR_PRODUTO = /<div\b[^>]*\sdata-lp-produto\s*=\s*["']?(\d+)["']?[^>]*>/gi;
export const htmlProduto = id => `<div class="lp-prod-caixa">\n  <div data-lp-produto="${id}"></div>\n</div>`;

// opções do vídeo. hvsl: ele entra à direita do texto da Headline (nome na tela: HVLS) · os demais são da CTAVSL · quando: 'ja' ou 'fim' (o botão fica apagado até o vídeo acabar)
export const VSL_PADRAO = { hvsl: false, barra: true, botao: true, texto: 'Quero começar agora', link: '', cor: '#e0182d', cor_texto: '#ffffff', quando: 'ja' };
// link do botão: âncora da página, site, e-mail ou telefone; "wa.me/55…" ganha o https. null = inválido
export function linkCta(v) {
  const t = String(v ?? '').trim(); if (!t || /^#[\w-]+$/.test(t) || /^(mailto:|tel:)[^\s"'<>]+$/i.test(t)) return t;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch { return null; }
}
// Headline com o vídeo: ele toma o lugar da imagem (a do <figure> ou a última) e, sem imagem, ganha uma coluna à direita. O HTML guardado não muda: desligar traz a imagem de volta
export function comVideo(html) {
  if (!html || html.search(LUGAR_VIDEO) >= 0) return html;
  const img = /<picture\b[\s\S]*?<\/picture>|<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi, todas = [...html.matchAll(img)], fig = html.search(/<figure\b/i), m = (fig >= 0 && todas.find(x => x.index > fig)) || todas.at(-1);
  return m ? `${html.slice(0, m.index)}<div data-lp-video></div>${html.slice(m.index + m[0].length)}` : `<div class="lp-hvsl"><div class="lp-hvsl-t">${html}</div><div><div data-lp-video></div></div></div>`;
}

export const GRUPOS = { oferta: 'Oferta', texto: 'Texto', design: 'Design', conversao: 'Conversão', seo: 'SEO' };
// requisitos de uma página nova: [grupo, nome, peso, o que precisa acontecer para merecer 10]
export const REQUISITOS_PADRAO = [
  ['oferta', 'Promessa clara', 5, 'Em 5 segundos, a primeira dobra diz o que é, para quem é e o que a pessoa ganha.'],
  ['oferta', 'Diferencial', 4, 'Fica claro por que escolher esta oferta, e não outra ou nenhuma.'],
  ['oferta', 'Prova e credibilidade', 4, 'As afirmações têm sustentação real (dados, relatos, credenciais), sem nada inventado.'],
  ['texto', 'Foco no público', 4, 'Fala com uma pessoa definida, usando as dores, os desejos e as palavras dela.'],
  ['texto', 'Leitura rápida', 3, 'Títulos que contam a história sozinhos, frases curtas e nenhum parágrafo com mais de 4 linhas.'],
  ['design', 'Hierarquia visual', 4, 'O olhar vai primeiro ao que importa: tamanhos, contraste e espaço separam o principal do secundário.'],
  ['design', 'Identidade consistente', 3, 'Cores, fontes, botões e espaços se repetem e seguem o design prompt.'],
  ['design', 'Celular e contraste', 4, 'Funciona em 360 px sem rolagem lateral; textos e botões têm contraste e tamanho confortáveis.'],
  ['conversao', 'Ação única e visível', 5, 'Há uma ação principal, com o mesmo verbo, na primeira dobra e repetida ao longo da página.'],
  ['conversao', 'Objeções respondidas', 4, 'As dúvidas que impedem a decisão (preço, risco, tempo, confiança) são respondidas antes do fim.'],
  ['conversao', 'Pouco atrito', 3, 'O formulário pede só o necessário e diz o que acontece depois do envio.'],
  ['seo', 'Título e descrição', 3, 'O título e a descrição da página são específicos, com o termo que o público busca.'],
  ['seo', 'Estrutura e imagens', 2, 'Um único h1, subtítulos em ordem e texto alternativo em todas as imagens.'],
];

// texto → endereço: sem acentos, minúsculas e hífens
export const slugDe = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

// "#curso, Vendas  online" → "curso, vendas online"
export const arrumarHashtags = t => [...new Set(String(t || '').split(/[,#\n]+/).map(x => x.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 20).join(', ');

// âncora de cada seção, única na página: o tipo ou o nome da seção criada à mão
export function ancoras(secoes) {
  const usadas = new Set();
  return new Map(secoes.map(s => {
    const base = (tipoSecao(s.tipo) ? s.tipo : slugDe(s.nome)) || 'secao'; let a = base;
    for (let n = 2; usadas.has(a); n++) a = `${base}-${n}`;
    usadas.add(a); return [s.id, a];
  }));
}

// os textos do HTML de uma seção, na ordem: [{ ini, fim, texto }], sem os espaços em volta. É o que o "Refinar" edita. Fica de fora o que não aparece como texto
// Leitura numa passada só: uma tag que não fecha encerra a busca, em vez de repetir a procura a cada "<"
export function textosDe(html) {
  const l = [], cru = /^(script|style|textarea|title|iframe|noscript|template)$/; let i = 0, ini = 0;
  const junta = fim => { let a = ini, b = fim; while (a < b && ' \t\n\r\f'.includes(html[a])) a++; while (b > a && ' \t\n\r\f'.includes(html[b - 1])) b--; if (b > a) l.push({ ini: a, fim: b, texto: html.slice(a, b) }); };
  while ((i = html.indexOf('<', i)) >= 0) {
    if (!/[a-z/!?]/i.test(html[i + 1] || '')) { i++; continue; }   // "<" solto é texto
    junta(i);
    if (html.startsWith('<!--', i)) { const f = html.indexOf('-->', i + 4); if (f < 0) return l; ini = i = f + 3; continue; }
    let f = i + 1, aspas = ''; for (; f < html.length; f++) { const c = html[f]; if (aspas) { if (c === aspas) aspas = ''; } else if (c === '>') break; else if (c === '"' || c === "'") aspas = c; }
    if (f >= html.length) return l;
    const tag = /^[a-z][a-z0-9]*/i.exec(html.slice(i + 1, i + 20))?.[0].toLowerCase(); ini = i = f + 1;
    if (cru.test(tag || '')) { const r = new RegExp(`</${tag}[\\s>]`, 'gi'); r.lastIndex = i; const m = r.exec(html); if (!m) return l; ini = i = m.index; }
  }
  ini = Math.min(ini, html.length); junta(html.length);
  return l;
}
// troca o n-ésimo texto por "novo" (já em HTML). Vazio: sai também a tag que só existia por causa dele, para não sobrar etiqueta ou botão sem texto
export function trocarTexto(html, n, novo) {
  let { ini, fim } = textosDe(html)[n];
  for (let a, b; !novo && (a = /<(span|strong|b|em|i|small|mark|u|a|button|p|h[1-6]|li)(?:\s[^<>]*)?>\s*$/i.exec(html.slice(0, ini))) && (b = /^\s*<\/([a-z0-9]+)\s*>/i.exec(html.slice(fim))) && a[1].toLowerCase() === b[1].toLowerCase();) { ini = a.index; fim += b[0].length; }
  return html.slice(0, ini) + novo + html.slice(fim);
}

// o que a IA deixou para o usuário preencher: [inserir preço]
export const marcadores = (secoes, video, vsl) => [...new Set([...secoes.filter(s => s.ativo).flatMap(s => s.html.match(/\[(?:inserir|confirmar)[^\]<>]{0,80}\]/gi) || []), ...(!video && usaVideo(secoes, vsl) ? ['[inserir link do vídeo do YouTube]'] : [])])];
