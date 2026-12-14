import { cookies, headers } from 'next/headers';
import { Inter } from 'next/font/google';
import ModoApp from '@/components/ModoApp';
import Shell from '@/components/membros/Shell';
import { pode } from '@/lib/ferramentas';
import { ehApp } from '@/lib/app';
import { areasDe, ehProfessor, projetosDe } from '@/lib/membros-areas';
import { userFromToken, COOKIE } from '@/lib/auth';

const inter = Inter({ subsets: ['latin'], variable: '--mb-fonte' });

// no aplicativo a página vai até as bordas da tela, por baixo das barras do sistema
export async function generateViewport() { return ehApp(await headers()) ? { viewportFit: 'cover' } : {}; }

// Moldura da Academy. Tema e modo vêm de cookies, para a página já nascer certa. Sem sessão ou sem acesso, quem responde é a página
export default async function Layout({ children }) {
  const jar = await cookies(), user = userFromToken(jar.get(COOKIE)?.value), app = ehApp(await headers());
  if (!user || !pode(user, 'membros')) return app ? <ModoApp app fonte={inter.variable}>{children}</ModoApp> : children;
  const areas = areasDe(user);
  return <Shell app={app} user={user} areas={areas} projetos={projetosDe(areas)} fonte={inter.variable} temaInicial={jar.get('mm_mb_tema')?.value === 'claro' ? 'claro' : 'escuro'} modoInicial={!app && ehProfessor(user) && jar.get('mm_mb_modo')?.value === 'editar'}>{children}</Shell>;
}
