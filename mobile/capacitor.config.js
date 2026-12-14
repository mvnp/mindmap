const origem = new URL(process.env.ACADEMY_URL || process.env.APP_URL);
const local = process.env.ACADEMY_DEV === '1';
if (origem.protocol !== 'https:' && !(local && origem.protocol === 'http:')) throw Error('Use HTTPS ou habilite ACADEMY_DEV=1 no servidor de teste.');
if (origem.username || origem.password) throw Error('Informe só o endereço da Academy.');

module.exports = {
  appId: 'br.com.axitech.academy',
  appName: 'Academy',
  webDir: 'www',
  backgroundColor: '#0e0d0e',
  server: { url: origem.origin + '/membros', errorPath: 'sem-conexao.html', cleartext: local && origem.protocol === 'http:' },
  plugins: {
    SystemBars: { style: 'DARK', insetsHandling: 'css' },
    SplashScreen: { androidSplashResourceName: 'abertura', launchShowDuration: 700, backgroundColor: '#0e0d0e', showSpinner: false },
  },
  android: { appendUserAgent: ' AcademyApp/1' },
};
