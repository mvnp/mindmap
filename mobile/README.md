# Academy Android

O Capacitor abre o Next.js publicado em `/membros`. O servidor entrega as páginas e as APIs do mesmo domínio usam o cookie da sessão. O marcador `AcademyApp/1` adapta a interface. A autorização continua no servidor. O APK não inclui cursos, banco, tokens ou senha do aluno.

O identificador provisório é `br.com.axitech.academy`. A variante de teste acrescenta `.local`. Confirme o identificador e a identidade visual antes de cadastrar na loja.

## Teste no Windows

Use Node 24 ou superior, JDK 21 e SDK Android 37. Na raiz, execute `npm.cmd ci`, `npm.cmd ci --prefix mobile` e `node --test mobile/academy.test.mjs`. O teste usa SQLite em memória.

Inicie o Next com `MINDMAP_DB` apontando para uma cópia do banco, os uploads de teste e a configuração de reprodução da Bunny. Evite usar uma cópia com tarefas de exclusão de vídeo pendentes ou chaves de escrita. No primeiro terminal, use os comandos abaixo.

```powershell
$env:APP_URL = 'http://localhost:3210'
$env:MINDMAP_DB = "$PWD/mindmap.db"
npm.cmd run dev -- -H 127.0.0.1 -p 3210
```

No segundo terminal, com um único aparelho ou emulador autorizado, execute os próximos comandos. Se houver vários, use `adb -s SERIAL`.

```powershell
adb reverse tcp:3210 tcp:3210
$env:ACADEMY_DEV = '1'
$env:ACADEMY_URL = 'http://localhost:3210'
npm.cmd run apk --prefix mobile
adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

O endereço HTTP é exclusivo de desenvolvimento. Sincronize de novo para HTTPS antes de versionar o projeto Android. O uso de `server.url` em produção exige validar a navegação e os plugins a cada atualização do Capacitor.

## Pacotes assinados

O script `mobile/assinar.ps1` lê a chave `academy.jks` com alias `academy` e a senha em `senha.dpapi` na pasta `.android/academy-assinatura` do usuário do Windows. Use o perfil que protegeu a senha com DPAPI. Guarde uma cópia segura da chave e da senha em cofre separado. A cópia isolada do arquivo DPAPI depende do perfil e do computador originais.

Defina `ACADEMY_URL` com a origem HTTPS do site e execute `./mobile/assinar.ps1` na raiz. Os arquivos gerados são `Academy.apk` e `Academy.aab`. Confirme o certificado com `apksigner verify --print-certs Academy.apk` e a assinatura do bundle com `jarsigner -verify Academy.aab`. O script não publica pacotes.

Antes da loja, publique as mudanças web mediante autorização, confira a experiência com o marcador do app, teste em aparelho físico com vídeo vertical e horizontal e valide a conta de revisão. Para inventariar as aulas que ainda dependem do YouTube, execute esta consulta em uma cópia atualizada do banco.

```sql
SELECT k.id, k.titulo, count(*) AS aulas_youtube
FROM membros_aulas a
JOIN membros_modulos m ON m.id = a.pai_id
JOIN membros_categorias c ON c.id = m.pai_id
JOIN membros_cursos k ON k.id = c.pai_id
WHERE a.provedor = 'youtube'
GROUP BY k.id, k.titulo ORDER BY k.id;
```
