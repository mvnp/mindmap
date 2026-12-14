import { headers } from 'next/headers';
import { Inter } from 'next/font/google';
import { ehApp } from '@/lib/app';
import { ModoAuth } from './AuthShell';
import './membros/membros.css';

const inter = Inter({ subsets: ['latin'], variable: '--mb-fonte' });

export async function generateViewport() {
  return ehApp(await headers()) ? { viewportFit: 'cover' } : {};
}

export async function generateMetadata() {
  return ehApp(await headers()) ? { title: 'Academy', description: 'Assista às suas aulas.' } : {};
}

export default async function AuthLayout({ children }) {
  if (!ehApp(await headers())) return children;
  return <ModoAuth value={inter.variable}>{children}</ModoAuth>;
}
