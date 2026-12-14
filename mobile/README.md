# Aplicativo Academy (Android)

Aplicativo do aluno, feito com Capacitor. Ele abre o site publicado (`/membros`) dentro do app: mudança de tela no site chega ao aluno no deploy, sem nova versão na loja. Só muda aqui o que é nativo: ícone, abertura, permissões, plugins e o arquivo `player.js`.

O site reconhece o aplicativo pela marca `AcademyApp/1` no user-agent (`lib/app.js`). No navegador, nada disso aparece.

## Gerar o APK

Precisa de Node, JDK 21 (`JAVA_HOME`) e Android SDK (`ANDROID_HOME`).

```bash
cd mobile
npm ci
ACADEMY_URL=https://endereco-do-site npx cap sync android   # só a origem, sem /membros
cd android
./gradlew assembleRelease    # APK: app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease      # AAB da Play Store: app/build/outputs/bundle/release/app-release.aab
```

A cada versão enviada à loja, aumente `versionCode` e ajuste `versionName` em `android/app/build.gradle`.

Com `ACADEMY_URL=http://...` (servidor de teste), o app aceita conexão sem HTTPS e fica aberto à depuração. Nunca distribua esse APK: rode o `sync` com o endereço `https` antes de gerar a versão final.

## Assinatura

A versão final é assinada com a chave indicada em `mobile/assinatura.properties`:

```properties
arquivo=assinatura/academy.jks
senha=...
alias=academy
```

O `.jks` e o `assinatura.properties` **ficam fora do git**. Guarde uma cópia dos dois fora do computador: sem essa chave, não dá para atualizar o app já instalado nos aparelhos.

## Testar no emulador

```bash
ACADEMY_URL=http://localhost:3000 npx cap sync android
adb reverse tcp:3000 tcp:3000
cd android && ./gradlew installDebug
```

## Tela cheia

O botão de tela cheia do player da Bunny é ligado à tela cheia do app por `android/app/src/main/assets/player.js`, que só roda dentro do player. Se a Bunny mudar o player e esse botão falhar, o botão "Tela cheia" abaixo do vídeo continua funcionando (`components/membros/telaCheia.js`).
