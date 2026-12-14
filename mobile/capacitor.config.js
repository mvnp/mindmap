// O app abre o site publicado dentro da WebView. O endereço vem de ACADEMY_URL, sem o /membros: ACADEMY_URL=https://exemplo.com.br npx cap sync android
const site = (process.env.ACADEMY_URL || '').replace(/\/+$/, '');
if (!/^https?:\/\/[^/]+$/.test(site)) throw new Error('Defina ACADEMY_URL com o endereço do site, só a origem. Exemplo: https://exemplo.com.br');
const teste = site.startsWith('http:');   // servidor de teste, sem https: só em desenvolvimento

module.exports = {
  appId: 'br.com.axitech.academy',
  appName: 'Academy',
  webDir: 'www',
  backgroundColor: '#0e0d0e',
  // a página de erro abre em https://localhost: o endereço do site vai junto, depois do #, para o "Tentar de novo" saber aonde voltar
  server: { url: `${site}/membros`, errorPath: `sem-conexao.html#${site}/membros`, cleartext: teste },
  android: { appendUserAgent: 'AcademyApp/1', webContentsDebuggingEnabled: teste },
  plugins: {
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
    SplashScreen: { launchShowDuration: 4000, launchAutoHide: true, backgroundColor: '#0e0d0e' },   // quem fecha é a página, quando aparece (nativo.js); os 4 s são o limite
  },
};
