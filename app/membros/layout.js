import { ehApp } from '@/lib/app';
import { cookies, headers } from 'next/headers';
import { Inter } from 'next/font/google';
import Shell from '@/components/membros/Shell';
import { pode } from '@/lib/ferramentas';
import { areasDe, ehProfessor, projetosDe } from '@/lib/membros-areas';
import { userFromToken, COOKIE } from '@/lib/auth';

export async function generateViewport() { return ehApp(await headers()) ? { viewportFit: 'cover' } : {}; }

const inter = Inter({ subsets: ['latin'], variable: '--mb-fonte' });

// Moldura da Academy. Tema e modo vêm de cookies, para a página já nascer certa. Sem sessão ou sem acesso, quem responde é a página
export default async function Layout({ children }) {
  const jar = await cookies(), user = userFromToken(jar.get(COOKIE)?.value);
  if (!user || !pode(user, 'membros')) return children;
  const areas = areasDe(user), app = ehApp(await headers());
  return <Shell app={app} user={user} areas={areas} projetos={projetosDe(areas)} fonte={inter.variable} temaInicial={jar.get('mm_mb_tema')?.value === 'claro' ? 'claro' : 'escuro'} modoInicial={!app && ehProfessor(user) && jar.get('mm_mb_modo')?.value === 'editar'}>{children}</Shell>;
}
