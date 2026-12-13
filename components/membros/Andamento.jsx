'use client';
// Aviso dos envios de vídeo em andamento, em qualquer tela da Academy. Leva à fila, em Vídeos.
import Link from 'next/link';
import Icone from './Icone';
import { resumo, useEnvios } from './envios';

export default function Andamento() {
  const envios = useEnvios(), r = resumo(envios); if (!r.ativos) return null;
  return <Link className="mb-andamento" href={envios.find(x => x.estado !== 'feito').base}><Icone n="enviar" t={18} /><span><b>Enviando vídeos: {r.pct}%</b><small>{r.feitos} de {r.n} · não feche esta página</small><span className="mb-pct"><span style={{ width: `${r.pct}%` }} /></span></span></Link>;
}
