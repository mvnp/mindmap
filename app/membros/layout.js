import { cookies } from 'next/headers';
import { Inter } from 'next/font/google';
import Shell from '@/components/membros/Shell';
import { pode } from '@/lib/ferramentas';
import { areasDe, ehProfessor, projetosDe } from '@/lib/membros-areas';
import { userFromToken, COOKIE } from '@/lib/auth';

const inter = Inter({ subsets: ['latin'], variable: '--mb-fonte' });

// Moldura da área de membros. Tema e modo vêm de cookies, para a página já nascer certa. Sem sessão ou sem acesso, quem responde é a página
export default async function Layout({ children }) {
  const jar = await cookies(), user = userFromToken(jar.get(COOKIE)?.value);
  if (!user || !pode(user, 'membros')) return children;
  const areas = areasDe(user);
  return <Shell user={user} areas={areas} projetos={projetosDe(areas)} fonte={inter.variable} temaInicial={jar.get('mm_mb_tema')?.value === 'claro' ? 'claro' : 'escuro'} modoInicial={ehProfessor(user) && jar.get('mm_mb_modo')?.value === 'editar'}>{children}</Shell>;
}
