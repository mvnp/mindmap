import './globals.css';
export const metadata = { title: 'Mindmap', description: 'Mapas mentais por projeto' };
export default function RootLayout({ children }) {
  // O Capacitor injeta variáveis de recorte e postura no style do html antes da hidratação.
  return (<html lang="pt-BR" suppressHydrationWarning><body>{children}</body></html>);
}
