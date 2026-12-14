// O site está aberto dentro do aplicativo da Academy? O app acrescenta esta marca ao user agent (mobile/capacitor.config.js).
// Serve SÓ para a aparência, nunca para permissão: qualquer um pode imitar um user agent.
export const ehApp = headers => /\bAcademyApp\/\d/.test(headers.get('user-agent') || '');

// as únicas páginas que abrem no app. O resto do site leva à Academy
const PAGINAS = ['/login', '/recuperar-senha', '/redefinir-senha', '/verificar', '/convite', '/membros'];
export const desvioDoApp = caminho => (PAGINAS.includes(caminho) || caminho.startsWith('/membros/') ? null : caminho === '/cadastro' ? '/login' : '/membros');

// a árvore que o app recebe. Não há venda nele: nem preço nem link de compra chegam à página. O master abre tudo, até o que está inativo para os alunos
const livre = x => ({ ...x, bloqueado: false });
export const paraApp = (arvore, user) => arvore.map(p => ({ ...p, cursos: p.cursos.map(c => ({ ...c, link_compra: '', categorias: user.master ? c.categorias.map(g => ({ ...livre(g), modulos: g.modulos.map(livre) })) : c.categorias })) }));
