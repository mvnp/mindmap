// Layout das telas de entrada (login, senha, verificação e convite): diz a elas se estão no aplicativo.
import { headers } from 'next/headers';
import { Inter } from 'next/font/google';
import { ehApp } from '@/lib/app';
import ModoApp from './ModoApp';

const inter = Inter({ subsets: ['latin'], variable: '--mb-fonte', preload: false });   // só o app usa: o navegador não a baixa

export async function generateViewport() { return ehApp(await headers()) ? { viewportFit: 'cover' } : {}; }
export async function generateMetadata() { return ehApp(await headers()) ? { title: 'Academy' } : {}; }
export default async function LayoutEntrada({ children }) { return <ModoApp app={ehApp(await headers())} fonte={inter.variable}>{children}</ModoApp>; }
