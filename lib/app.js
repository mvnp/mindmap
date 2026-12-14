// Identifica apenas a apresentação. A autorização continua na sessão e nas regras da Academy.
export const ehApp = headers => /(?:^|\s)AcademyApp\/1(?:\s|$)/.test(headers.get('user-agent') || '');
