// ícones da Academy (traço único, 24×24)
const D = {
  busca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20.5 20.5 16 16', x: 'M6 6l12 12M18 6 6 18', sino: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0',
  baixo: 'M6 9l6 6 6-6', esq: 'M15 5l-7 7 7 7', dir: 'M9 5l7 7-7 7', volta: 'M20 12H4M11 5l-7 7 7 7', pessoa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20.5a7 7 0 0 1 14 0', sair: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  cadeado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', aberto: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2', certo: 'M5 12.5l4.5 4.5L19 7.5',
  circulo: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17', feito: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M8.3 12.3l2.6 2.6 4.8-5.2', aula: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M10.3 8.8v6.4l5-3.2z',
  sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4', lua: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  lapis: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19z', lixo: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13', mais: 'M12 5v14M5 12h14', clonar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  suporte: 'M4 14v-2a8 8 0 0 1 16 0v2M4 13.5h3v5.5H5.5A1.5 1.5 0 0 1 4 17.5zM20 13.5h-3v5.5h1.5a1.5 1.5 0 0 0 1.5-1.5zM17 19c0 1.7-2 2.5-4.5 2.5',
  som: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mudo: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', cheia: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  expandir: 'M3 5h18v14H3zM10 12H6.5M8 10l-2 2 2 2M14 12h3.5M16 10l2 2-2 2', encolher: 'M3 5h18v14H3zM8 9h8v6H8z',
  grafico: 'M4 20V10M10 20V4M16 20v-7M21 20H3', clipe: 'M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10 17a1.7 1.7 0 0 1-2.4-2.4L15 7.3',
  trocar: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', grade: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  email: 'M3 5h18v14H3zM3.5 6l8.5 7 8.5-7', etiqueta: 'M4 4h8l8.5 8.5-7.5 7.5L4 12zM8.2 8.2h.01',
  enviar: 'M12 16V4M7 9l5-5 5 5M4 15v5h16v-5', video: 'M3 6h12v12H3zM15 10.5l6-3.5v10l-6-3.5', alerta: 'M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01',
  play: 'M7 4.5v15l13-7.5z', pausa: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
};
export default function Icone({ n, t = 18, cheio = n === 'play' || n === 'pausa', className }) {
  return <svg className={className} width={t} height={t} viewBox="0 0 24 24" fill={cheio ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={cheio ? 1 : 1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={D[n]} /></svg>;
}
