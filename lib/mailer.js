// Envio de e-mails. A conta de SMTP vem de lib/smtp.js: a do sistema (Funções admin ou .env) ou, com `de`, a da pessoa.
// Sem SMTP no sistema, o e-mail só é escrito no log do servidor (docker logs mindmap).
import { enviarPor, envioDe, envioDoSistema } from './smtp.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// corpo padrão (texto + HTML) dos e-mails com link especial
export function linkMail({ titulo, texto, botao, link }) {
  return {
    text: `${titulo}\n\n${texto}\n\n${botao}: ${link}\n`,
    html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#222">
  <div style="font-size:22px;margin-bottom:16px">mind<b style="color:#ff6b6b">map</b></div>
  <h2 style="margin:0 0 12px">${esc(titulo)}</h2>
  <p style="line-height:1.5">${esc(texto)}</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#4f7cf7;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">${esc(botao)}</a></p>
  <p style="color:#888;font-size:12px;word-break:break-all">Se o botão não funcionar, copie este endereço no navegador:<br>${esc(link)}</p>
</div>`,
  };
}

// de: id de quem está enviando (convites); sem ele, é um e-mail da conta (confirmação, senha) e sai sempre pelo sistema.
// nunca lança erro: falha de e-mail não pode derrubar o cadastro nem revelar se o e-mail existe
export async function sendMail({ de, to, subject, text, html }) {
  const envio = de ? envioDe(de) : envioDoSistema();
  if (!envio) { console.log(`[mail] não enviado para ${to}: a conta ${de} não tem SMTP próprio nem usa o do sistema`); return false; }
  if (!envio.cfg) { console.log(`\n[mail] (sem SMTP) Para: ${to}\n[mail] Assunto: ${subject}\n[mail] ${text}\n`); return 'log'; }
  try {
    const info = await enviarPor(envio, { to, subject, text, html });
    console.log(`[mail] enviado para ${to}: ${subject} (${info.messageId})`);
    return 'smtp';
  } catch (e) {
    console.error(`[mail] falha ao enviar para ${to} (${envio.origem}): ${e.message}`);
    return false;
  }
}
