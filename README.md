# Mindmap

Ferramenta de mapas mentais (estilo Miro) organizada por **Projetos**, com mais três ferramentas na mesma conta: [Roadmap](#roadmap-gerador-de-roteiros), [Kanban](#kanban-quadros-de-demandas) e [Academy](#academy-cursos-e-mentorias). Next.js (React + rotas de API) com SQLite para guardar os dados.

## Rodar com Docker (recomendado)

Requer apenas o Docker.

```bash
git clone https://github.com/mvnp/mindmap.git
cd mindmap
docker compose up -d
```

Abra http://localhost:3000.

- **Outra porta:** `PORT=8080 docker compose up -d` (PowerShell: `$env:PORT=8080; docker compose up -d`).
- **Parar:** `docker compose down` (mantém os dados).
- **Apagar tudo, inclusive os mapas:** `docker compose down -v`.
- **Atualizar após mudar o código:** `docker compose up -d --build`.

Sem o compose:

```bash
docker build -t mindmap .
docker run -d --name mindmap --restart unless-stopped -p 3000:3000 -v mindmap-data:/data mindmap
```

### Banco de dados

O banco SQLite (`mindmap.db`) fica no volume `mindmap-data` (`/data` no container). Ele é criado sozinho na primeira requisição, já com **Projeto 1** (exemplo), **Projeto 2** e **Projeto 3**. Nas próximas subidas o banco existente é reaproveitado, e as migrações são aplicadas automaticamente.

## Rodar sem Docker

Requer **Node.js 22.5+** (usa o `node:sqlite` nativo, sem pacotes nativos).

```bash
npm install
npm run dev          # desenvolvimento em http://localhost:3000
# ou
npm run build && npm start
```

O banco é criado em `./mindmap.db`. Para usar outro caminho: `MINDMAP_DB=/caminho/mindmap.db`.

## Contas, login e usuário master

Todas as rotas exigem login, exceto **login, cadastro, recuperar/redefinir senha e verificação**. Cada projeto pertence a um usuário.

- **Cadastro:** nome, sobrenome, e-mail, telefone (máscara brasileira na tela; no banco vai só com dígitos) e senha (mín. 8 caracteres, guardada com hash scrypt).
- **Verificação de e-mail e "esqueci a senha":** usam links especiais de uso único (`/verificar?token=…`, `/redefinir-senha?token=…`). Saem pelo SMTP do sistema; sem nenhum configurado, os links aparecem no log do servidor (`docker logs mindmap`). A conta nasce com `verificado = 0` e **não consegue entrar** até clicar no link de confirmação (que então redireciona para o login). O login oferece "Reenviar e-mail de confirmação".
- **Sair:** botão na barra lateral.
- **Master:** coluna `master` (padrão 0). Só o master vê, nas sidebars das ferramentas, a seção recolhível **Funções admin**, com **Usuários**, **Academy** (cria, edita, desativa e exclui Academies e vincula usuários a elas), **Funcionalidades** (importa e exporta as listas do painel da direita), **E-mail (SMTP)**, **Saldo de IA** e **Banco de dados** (tela cheia, com as tabelas e seus dados; hashes ficam ocultos). Ele também é o único que marca funcionalidades como desenvolvidas.
- **Usuários (master):** lista, cria, edita, bloqueia e exclui contas e escolhe **quais ferramentas** cada uma acessa (coluna `ferramentas`; padrão: Mindmap, Roadmap e Kanban; o master acessa sempre todas). **Academy** abre também a lista dos cursos a liberar para o aluno. **Professor** é um perfil à parte, que se soma às ferramentas escolhidas e sempre inclui a Academy. Nas sidebars, as ferramentas sem acesso aparecem desabilitadas, com um cadeado (a Academy não tem esse menu). Senha em branco na edição não muda a senha; trocar a senha ou bloquear encerra as sessões da pessoa. Conta criada pelo master já nasce com o e-mail confirmado. Bloquear (coluna `bloqueado`) impede a entrada e não apaga nada; excluir apaga também os mapas, roadmaps, quadros, landing pages (com os contatos recebidos) e anexos da pessoa. O master não pode bloquear, rebaixar nem excluir a própria conta. Excluir quem administra sozinho uma Academy passa a Academy para o master que excluiu, e os alunos não perdem nada. O acesso é conferido no servidor: as rotas de cada ferramenta estão em `lib/ferramentas.js`.
- **E-mail (SMTP):** em **Funções admin › E-mail (SMTP)** o master edita a conta de envio do sistema; enquanto nada for salvo ali, vale o `.env` (`SMTP_*` e `MAIL_FROM`). Cada usuário pode ter a própria, no ícone de envelope ao lado das notificações (na Academy, em **Meu e-mail de envio**).
  - *Convites* de mapas, quadros e alunos saem pelo SMTP de quem convida. Sem um próprio, saem pelo do sistema se a conta tiver **Usar o SMTP do sistema** (coluna `users.smtp_sistema`, no formulário do usuário); senão, não são enviados, e a tela avisa. Contas novas seguem a opção **Contas novas usam o SMTP do sistema**. Se o SMTP próprio falhar, o do sistema não entra no lugar.
  - *Confirmação de cadastro e recuperação de senha* saem sempre pelo sistema. Por isso o convite de aluno enviado pelo SMTP de um professor leva à página que pede o link da senha, e não ao link em si.
  - A senha é criptografada (`senha_enc`, com `AI_ENC_SECRET`) e nunca volta à tela; trocar o servidor exige digitá-la de novo. Quem não é master só usa portas de e-mail e servidores públicos. Código: `lib/smtp.js`, `lib/mailer.js`, `components/SmtpModal.jsx`.
- **Ao entrar:** a conta vai para a primeira ferramenta liberada, nesta ordem: Mindmap, Roadmap, Kanban, Academy, Landing Pages. As outras liberadas ficam no menu. Quem chegou por um link específico (`?next=`) volta para ele.

Criar (ou atualizar) o usuário master, vinculando a ele os projetos que ainda não têm dono:

```bash
docker exec -e MASTER_PASSWORD='sua-senha' mindmap node scripts/create-master.mjs --nome Nome --sobrenome Sobrenome --email voce@exemplo.com
```

A senha nunca fica no código nem no repositório. Em produção, defina `APP_URL` (ex.: `https://mindmap.exemplo.com`) para os links especiais, e sirva por HTTPS (o cookie de sessão ganha `Secure` automaticamente atrás de proxy com `X-Forwarded-Proto: https`).

## Como usar

- **Projetos:** painel à esquerda. `＋` cria, duplo clique renomeia, `×` exclui. Cada projeto tem o seu mapa.
- **Ferramentas:** o botão **☰** ao lado de "mindmap" abre e fecha uma segunda barra à esquerda (fechada por padrão; o navegador lembra o estado no cookie `mm_tools`). As ferramentas são cadastradas em `components/ToolsBar.jsx`; a primeira é o **Banco de dados** (só o master).
- **Tudo parte do nó central:** todo bloco descende dele; o nó central não pode ser excluído.
- **Salva a cada ação:** criar, editar, mover e excluir blocos são gravados na hora. Recarregar a página não perde nada.
- **Exportar / Importar:** botões na barra superior. A importação só é aceita em projeto zerado (apenas o nó central). Para levar mapas a outro PC: exporte o JSON e importe num projeto novo.

### Atalhos

| Tecla | Ação |
|---|---|
| Tab / Enter | criar filho / irmão |
| F2 ou duplo clique | editar texto |
| Del | excluir bloco (e seu ramo) |
| Espaço | recolher / expandir ramo |
| Ctrl+Z / Ctrl+Y | desfazer / refazer |
| M / S | ferramenta Mover / Selecionar |
| Shift+clique, Shift+arrastar, Ctrl+A | seleção múltipla |
| G | guias do mouse (cruz tracejada) |
| F12 | tela cheia da área de desenho (Esc sai) |
| Clique direito | menu (Padrão vertical) |

Outros: arraste a tela para navegar e use a roda do mouse para zoom; arraste um bloco sobre outro para mudar o pai; arraste as alças **esquerda ou direita** de um bloco selecionado para redimensioná-lo (o texto quebra linha; a borda do lado oposto fica parada). Com **vários blocos selecionados**, arrastar a alça de um deles redimensiona todos para a mesma largura. O espaço entre os blocos é **recalculado na hora**: quem ficaria sobreposto é empurrado (o de baixo desce com o seu ramo; filho invadido pelo pai alargado se afasta), e arrastar de volta devolve cada bloco ao lugar. Duplo clique numa alça volta à largura automática. Tudo isso é um único passo de Ctrl+Z.

## Assistente de IA (monta o mapa na sua frente)

O botão **✦ IA** (canto inferior direito) abre um chat com a Claude, que **vê o mapa e edita direto na tela**: um cursor animado vai até os blocos, cria, digita, liga, move, recolore, organiza e enquadra a câmera.

- **Setup (⚙):** sua chave da API da Anthropic, o modelo (Haiku 5.5, Sonnet 5.5, Opus 5.5 ou Fable 5.2), o nível de raciocínio e o **prompt** (instruções permanentes). A chave é guardada **criptografada (AES-256-GCM) no servidor**, é de uso pessoal e **nunca volta ao navegador** (só os 4 últimos caracteres). **Modelo e raciocínio** só podem ser mudados pelo master ou por quem usa chave própria (no Roadmap, vale também o token do projeto); para os demais os campos ficam travados e o servidor recusa a mudança. Uma chave que também está salva na conta de um master, no assistente ou num projeto, **não conta como própria**. Quem deixa de usar chave própria volta ao modelo padrão: **Haiku 5.5**, raciocínio Equilibrado, o mesmo de todo usuário e projeto novo.
- **Controles:** ⏸ Pausar / ▶ Continuar (congela o trabalho no ponto exato), ■ Parar (cancela a resposta em andamento; o que já foi feito fica) e ▶ Retomar (continua de onde parou). Velocidade do cursor: Lento · Normal · Rápido · Instantâneo. O chat pode ser minimizado sem interromper o trabalho.
- **Contexto:** a cada mensagem a IA recebe o estado completo do mapa (blocos, ids, hierarquia, posições, cores, seleção, área visível e zoom) e, se o 👁 estiver ligado, um **print da tela**. Também dá para **colar ou anexar imagens** (📎). Ela mesma pode chamar `ver_tela` para conferir o resultado.
- **Desfazer:** tudo que a IA faz no mapa em um pedido é **um único passo** de Ctrl+Z. O conteúdo dos blocos tem o seu próprio botão (abaixo).
- **Ferramentas da IA:** `criar_bloco`, `editar_bloco`, `mover_bloco`, `ligar_bloco` (liga/desliga linhas), `excluir_bloco`, `organizar`, `enquadrar`, `selecionar`, `ver_tela`, `ler_mapa`. Definidas em `lib/ai-tools.js` e executadas no navegador por `components/ai/executor.js`.
- **Conteúdo dos blocos pelo chat:** peça, por exemplo, "escreva o conteúdo do bloco selecionado em texto formatado", "gere título, descrição e palavras-chave", "apague o texto deste bloco" ou "coloque o PDF anexado no bloco Saúde Mental". Ferramentas (`components/ai/content.js`): `ler_conteudo`, `ler_arquivo` (só textos e imagens), `salvar_conteudo` (rich ou texto bruto; substituir, acrescentar no fim ou no começo), `excluir_conteudo`, `adicionar_arquivo` (anexo do chat ou arquivo de texto criado pela IA) e `remover_arquivo`.
- **Anexos do chat:** textos, imagens, PDFs e áudios (até 25 MB). PDFs, áudios e textos acima de 200 KB não são lidos pela IA; servem para ser colocados em blocos. Os anexos ficam disponíveis até recarregar a página ou limpar a conversa.
- **↶ Desfazer conteúdo:** restaura o que a IA alterou ou excluiu no conteúdo durante o último pedido (inclusive arquivos removidos, que voltam com novo id). A cópia fica na memória do navegador: vale até o próximo pedido ou até recarregar a página.
- **Custo:** cada pedido gasta tokens da **sua** conta Anthropic (cache automático do histórico). Há limite de 120 chamadas por 10 minutos por usuário.
- **Consumo registrado:** a tabela `ai_usage` guarda **um registro por prompt** (as várias chamadas à API de um mesmo prompt são somadas e `updated_at` avança a cada chamada). Colunas: `id`, `run_id`, `user_id`, `project_id`, `prompt` (até 2000 caracteres), `model`, `effort`, `input_tokens` (**total** de entrada = novos + cache escrito + cache lido), `output_tokens`, `cache_write_tokens`, `cache_read_tokens`, `calls` (chamadas à API), `tool_calls` (ações no mapa), `status` (`em_andamento`, `concluido`, `parado`, `erro`, `limite`), `error`, `cost_usd` (**estimativa**; preços em `lib/ai.js`), `created_at`, `updated_at`. Tokens de chamadas interrompidas ou com erro de conexão também entram. Pesquisas na web e o preço maior do Haiku acima de 100 mil tokens entram na estimativa. Cada usuário vê o próprio consumo (24 h, 30 dias e últimos prompts) no ⚙ Setup do chat; o master vê tudo em **Banco de dados**.
- **Saldo de IA (master):** em **Funções admin → Saldo de IA** o master informa o saldo inicial do **Claude** e do **Codex** (tabela `ai_saldos`) e vê quanto resta em cada um e no total: `saldo informado + lançamentos − soma de cost_usd em ai_usage desde a data do saldo`. Recargas e gastos feitos fora do sistema entram como lançamentos; informar um saldo novo recomeça a conta. Só há prompts do Claude em `ai_usage` (o sistema não chama o Codex), então o saldo do Codex só muda pelo que o master lança. A soma inclui todos os usuários, inclusive quem usa a chave de outra conta da Anthropic. Ao excluir um usuário, o que ele gastou vira um lançamento, para o saldo não subir.
- **Servidor:** defina `AI_ENC_SECRET` (qualquer texto longo e aleatório) no `.env` para a chave de criptografia ficar **fora do banco**. Sem ele, um segredo aleatório é gerado e guardado na tabela `app_secrets` (funciona, mas protege menos). Atrás do nginx, o streaming usa o cabeçalho `X-Accel-Buffering: no`; se houver outro proxy, desative o buffer para `/api/ai/chat`.

## Papéis por projeto, leitor e notificações

O papel é **por projeto**, não por conta: a mesma pessoa pode ser **dona** de um mapa e **leitora** de outro. A coluna `project_members.papel` guarda `leitor` ou `editor`; o dono do mapa é sempre `owner`.

- **Leitor** (padrão de quem aceita um convite): entra, vê o mapa e acessa os conteúdos (textos e arquivos), mas **não edita nada naquele projeto** (nem blocos, conteúdo, importação, IA, compartilhamento). A trava fica no **servidor** (`projectRole` → `viewer`; todas as rotas de escrita usam `canEditProject`/`ownsProject`) e a tela mostra tudo só leitura, com o rótulo "Somente leitura".
- **Promover/rebaixar:** o dono muda o papel em **Compartilhar → Pessoas** (seletor Leitor/Editor). Membros que já eram editores continuam editores.
- **Caixa de notificações (🔔 no painel):** convites pendentes para o e-mail da conta aparecem no sino da barra lateral, com **Aceitar** e **Recusar**, sem depender do e-mail (a caixa abre sozinha uma vez por sessão se houver convite). API: `GET /api/notificacoes` e `POST /api/notificacoes/:id` com `{ "acao": "aceitar" | "recusar" }`. O link do e-mail (`/convite?token=…`) continua funcionando.
- A coluna global `users.readonly`, da versão anterior, foi **removida** (migração automática).

## Exportar e importar o banco (master)

No topo de **Banco de dados**:

- **⬇ Exportar** baixa o banco inteiro num arquivo `.db` (cópia consistente, sem sessões nem links de uso único). **O arquivo é sensível:** contém e-mails, telefones, hashes das senhas, chaves de API criptografadas e, sem `AI_ENC_SECRET`, o segredo que as descriptografa.
- **⬆ Importar** **substitui todos os dados** pelos de um arquivo `.db` (máx. 100 MB), após confirmação. O arquivo precisa ser um banco do mindmap íntegro, com ao menos um master verificado. Antes, o banco atual é salvo ao lado dele como `mindmap.db.backup-AAAA-MM-DD-HHMMSS.db` (essas cópias não são apagadas sozinhas). A troca é uma transação: se algo falhar, nada muda. O esquema em uso é mantido e todas as sessões são encerradas.
- Os **arquivos anexados aos blocos** (pasta `uploads`) não fazem parte do banco: copie a pasta à parte.
- No Nginx, `client_max_body_size` precisa comportar o arquivo importado.
- API: `GET /api/admin/database` (exportar) e `POST /api/admin/database` com os bytes do arquivo (importar).

## Funcionalidades futuras de cada ferramenta

Roadmap, Kanban, Academy e Landing Pages têm um painel na borda direita com ideias para as próximas versões: título, descrição, importância e urgência (1 a 10) e feito/não feito. Há filtros pelos três, e um botão copia a explicação para colar numa IA. Só o master marca como feita e edita: o lápis ✎ de cada uma abre um modal com título, descrição, como ajuda, importância, urgência e complexidade, com microfone e ✦ IA nos textos. Não deixa salvar título ou descrição igual à de outra da mesma ferramenta. Na Academy, só o master vê o painel. O Mindmap tem a lista própria dele (tabela `features`).

- **Funcionalidades de segurança:** lista única para o sistema inteiro, numa aba vermelha acima da outra, em todas as ferramentas. Só o master vê, pela tela e pela API. Além dos três filtros, tem o de departamento (cookies, LGPD, criptografia, API…). O arquivo dela não fica no repositório, porque diz o que ainda falta proteger: o `.gitignore` barra `exportacoes/*seguranca*`, e ela é exportada à parte, em **Exportar segurança**.
- **Importar:** as listas não vêm com o código. Numa instalação nova, abra **Funções admin › Funcionalidades › Importar arquivo** e escolha `exportacoes/funcionalidades.json`. A tela mostra quantas são novas, atualizadas e iguais antes de gravar.
- Importar nunca apaga nem desmarca: a que já existe é atualizada, e o que está feito continua feito. Pode ser repetido. O que foi editado no painel volta ao texto do arquivo se ele for mais antigo: exporte antes para guardar as edições.
- **Sem repetição:** dentro de cada ferramenta, título ou descrição igual (sem contar maiúsculas, acentos e pontuação) é a mesma funcionalidade. Por isso, mudar só o título no arquivo renomeia a que existe. Uma nova com título e descrição muito parecidos com os de outra fica de fora. A tela lista as repetidas e o motivo antes de gravar. Ferramentas diferentes podem ter o mesmo título.
- **Exportar** baixa a lista atual no mesmo formato, um item por linha.
- Código: `lib/funcionalidades.js`, `lib/funcionalidades-sugestao.js` (✦), `components/FeaturesPanel.jsx`, `components/FuncionalidadeModal.jsx` (edição), `components/FuncionalidadesModal.jsx`. Tabela `funcionalidades`; o que havia em `roadmap_funcionalidades` passa para ela sozinho.

## Assistente de IA do banco de dados (master)

Dentro de **Banco de dados** (só o master) há um chat de IA igual ao dos mapas (mesma chave, modelo, velocidade, pausa/parar/retomar, anexos de texto e consumo em `ai_usage`), mas que **opera o banco**: você passa a missão ("crie 5 usuários não master", "troque a senha de fulano", "exclua os convites vencidos") e a tela abre a tabela, rola até as linhas e as destaca em tempo real.

- **Sempre ciente do banco:** o esquema (tabelas, colunas, tipos, chaves, ON DELETE, contagem de linhas) vai no prompt de sistema **a cada passo**, então reflete o que a própria IA acabou de mudar.
- **Ferramentas** (executadas no **servidor**, só para master): `ver_esquema`, `abrir_tabela`, `consultar` (filtros estruturados, sem SQL livre: sem injeção), `inserir_linhas`, `atualizar_linhas`, `excluir_linhas`. A IA **não altera o esquema** (nada de criar/apagar tabela ou coluna).
- **Segurança:** colunas de hash/chave (`senha_hash`, `token_hash`, `api_key_enc`, `secret_value`) nunca são lidas; a tabela `app_secrets` é invisível e intocável; `sessions`, `auth_tokens` e `ai_settings` não recebem inserções; alterar/excluir **exige filtro** (máx. 200/100 linhas por chamada); cada chamada é **tudo ou nada** (transação); valem as mesmas regras do visualizador (último master, nova senha vira hash e derruba as sessões); ela não exclui o master que está conversando nem encerra a sessão dele. Usuários criados nascem **verificados e não master**, com o projeto inicial do cadastro normal; a IA informa as senhas geradas na resposta (única vez).
- **Desfazer missão (↶):** tudo o que a IA alterou num pedido pode ser revertido (inserções, alterações e exclusões; a exclusão recria as linhas, mas não as filhas apagadas em cascata). O diário fica em memória do servidor (últimas 20 missões; some ao reiniciar).
- API: `POST /api/admin/ai/exec` e `POST /api/admin/ai/undo` (master); o chat usa `POST /api/ai/chat` com `scope: "db"`.

## Conteúdo de cada bloco

Selecione um bloco e clique em **📝** na barra dele para abrir o modal de **conteúdo**: título, descrição, palavras-chave, texto formatado (negrito, itálico, sublinhado, subtítulo, listas) e arquivos (**textos de qualquer extensão, imagens, PDFs e áudios**, vários de uma vez, até 25 MB cada e 20 por bloco). O botão **✦ IA** lê o que você escreveu (mais o caminho do bloco no mapa) e **propõe** um texto, acrescentado ao final do rascunho; **↶ Desfazer IA** volta ao anterior. Ao **Salvar**, abre um segundo modal que mostra tudo organizado: título, conteúdo e arquivos (galeria de imagens, player de áudio, PDFs, prévia de textos). Blocos com conteúdo ganham um selo 📝 que abre essa visualização. Quem só visualiza o projeto (público) vê o conteúdo, mas não edita.

- **Onde ficam os arquivos:** em disco, dentro do volume de dados: `<pasta do banco>/uploads/<projeto>/<conteúdo>/<nome aleatório>.<ext>` (`/data/uploads` no Docker; mude com `MINDMAP_UPLOADS`). O caminho relativo é gravado em `conteudo_arquivos.caminho`; título, descrição, palavras-chave e texto ficam em `conteudos` (um por bloco). Os arquivos só são servidos pela rota autenticada, com `nosniff` e `sandbox`; o texto formatado é higienizado (DOMPurify) ao salvar e ao exibir.
- **Backup:** copie também `/data/uploads` junto com `mindmap.db`. Excluir o projeto apaga os arquivos dele.
- **Nginx:** para enviar arquivos grandes, aumente `client_max_body_size` (ex.: `client_max_body_size 120m;`). O app aceita até 100 MB por envio.

## Roadmap (gerador de roteiros)

Ferramenta separada do mapa, em `/roadmap` (menu em todas as sidebars). Projeto → categorias → roteiros; cada usuário vê só os seus.

- Cada projeto tem token da API (criptografado), modelo e prompt. Sem token próprio, usa a chave do assistente do usuário.
- O roteiro tem resumo, texto, especificações, arquivos, links e vídeos do YouTube. Cada diretiva do projeto recebe nota de 0 a 10; a nota geral é a média ponderada pelos pesos.
- **✦** ao lado do microfone: a IA pesquisa na web e propõe um texto para o campo. A Anthropic cobra as buscas à parte dos tokens, e elas não entram na estimativa de custo do app.
- O projeto tem três visualizações: **Cards**, **Lista** (arraste as linhas para ordenar; a ordem é salva na hora) e **Calendário** (arraste um roteiro para um dia; uma data por roteiro).
- A IA cria, altera, ordena, agenda e exclui roteiros, categorias e projetos. Exclusões pedem confirmação na tela e não podem ser desfeitas.
- **Exportar / Importar projeto:** “Exportar”, na página do projeto, baixa um `.json` com roteiros, diretivas, notas, links e anexos (sem o token da API). O botão ⬆ ao lado de “Projetos” cria um projeto novo a partir dele, sem alterar o que já existe. Diferente do Importar do banco, que substitui tudo.
- **Gerar prompt** (dentro do roteiro): escreve e copia um prompt pronto para outra IA gerar uma única imagem, a capa do YouTube ou do Reels. O design prompt do projeto serve de referência de estilo e não é colado no texto. O design prompt fica em Configurar projeto (coluna `roadmap_projetos.design_prompt`).
- **Exportar PDF** (modo Visualizar): abre a impressão do navegador com um documento limpo; escolha "Salvar como PDF".
- Código: `lib/roadmap*.js`, `app/api/roadmap/`, `components/roadmap/`. Tabelas `roadmap_*`; arquivos em `uploads/roadmap/`.

## Kanban (quadros de demandas)

Terceira ferramenta, em `/kanban` (menu em todas as sidebars), trazida do `sistemaimobiliario` com o layout do Roadmap. Cada usuário tem os próprios quadros e pode compartilhá-los.

- **Etapas:** Backlog, A fazer, Em andamento, Em teste e Concluído. O botão **Impedimentos** mostra essa etapa no lugar de Concluído.
- **Card:** título, descrição formatada, responsável, prioridade, vencimento, até 5 tags, anexos (25 MB cada, 20 por card) e histórico de quem criou, editou e moveu.
- **Microfone e ✦ nos campos** (quadro: nome e descrição; card: título, descrição e tags): dite, ou deixe a IA ler o que está escrito e propor um texto. A proposta só entra se você clicar em **Usar**, e dá para voltar ao texto anterior. Usa a chave e o modelo que cada pessoa cadastrou no assistente do Mindmap, sem pesquisa na web.
- **Enviar para o Kanban:** um tópico do Mindmap (ícone do Kanban na barra do bloco ou botão direito) ou um roadmap de qualquer projeto (botão na página do roteiro) vira um card **vinculado**. O texto é copiado no envio (com subtópicos, roteiro e anexos, se quiser); depois cada lado é editado por conta própria. O bloco e o roadmap mostram a etapa atual do card, e o card leva de volta à origem. Cada origem entra uma vez em cada quadro; excluir ou desvincular um lado não apaga o outro. Quem está no quadro sem acesso à origem só vê que existe um vínculo. Tabela `kanban_origens`, envio em `lib/kanban-envio.js`.
- **Mover:** arraste entre as colunas ou dentro de uma delas; no celular e no teclado, abra o card e use **Mover para**. A ordem é salva na hora. O botão ⇅ da coluna só muda a forma de ver.
- **Período:** o quadro abre com os cards criados, editados ou movidos nos últimos 7 dias. Quando há cards fora dele, a tela diz quantos são e oferece **Mostrar todos**.
- **Compartilhar:** igual ao mapa: privado, convidados ou público, link único (`/kanban?q=<uuid>`), convite por e-mail e pelo 🔔, papéis leitor e editor. Editor cria, altera, move e exclui cards; só o dono configura, compartilha e exclui o quadro. O responsável de um card é o dono ou alguém que aceitou o convite.
- As mudanças de outras pessoas aparecem ao clicar em **Atualizar** (não há tempo real).
- Código: `lib/kanban*.js`, `app/api/kanban/`, `components/kanban/`; convites e papéis em `lib/share.js`, comum ao mapa. Tabelas `kanban_*`; arquivos em `uploads/kanban/`.

## Academy (cursos e mentorias)

Quarta ferramenta, em `/membros`: cursos e mentorias em vídeo, com visual de streaming, tema escuro (padrão) ou claro.

- **Academies:** usuário professor → Academy → projetos. Cada Academy tem nome, endereço (`/membros/area/<endereço>`), projetos, produtos e alunos próprios, e nada passa de uma para outra. A **headline** da página inicial (título, categoria, resumo, descrição e capa, com microfone e ✦) é preenchida pelo master no cadastro da Academy ou pelo professor em **Editar › Editar Academy**; em branco, a página destaca a próxima aula de cada aluno. Quem tem várias Academies vê a headline ao abrir cada uma. Um professor pode administrar várias Academies, uma Academy pode ter vários professores, e a mesma pessoa pode ser aluna de várias: em `/membros` ela vê uma linha de cursos para cada. O master entra em todas: o botão **Academy** pergunta qual abrir. Só ele cria, desativa e exclui Academies e vincula usuários (**Funções admin › Academy**). O perfil decide o papel: professor vinculado é **gerente**, com o mesmo poder dos outros gerentes; qualquer outro entra como **aluno**, com os cursos bloqueados até alguém liberar. Aluno que depois vira professor continua aluno até ser vinculado de novo, e gerente que perde o perfil passa a aluno. Academy sem professor é gerida só pelo master. Academy inativa some para os alunos, e quem administra continua editando; excluir apaga tudo o que há dentro. O conteúdo de antes das Academies fica na do primeiro master, a LUMEN.
- **Alunos (modo Editar):** quem administra cadastra pelo e-mail da compra e libera os cursos. Conta nova recebe um link de 7 dias para criar a senha; conta que já existe só ganha os cursos. O professor nunca vê nem define senhas, nem o que a pessoa tem em outras Academies.
- **Estrutura:** projeto → curso ou mentoria → categoria → módulo → aula. A página inicial mostra só os cursos e as mentorias; ao abrir um deles, cada categoria é uma linha, com os cards dos módulos. Capas em 3:4 ou 9:16 (a escolha na categoria vale para os módulos dela); o módulo tem ainda a capa da headline, deitada, e o curso, a headline e as artes de Instagram (feed 4:5 e story 9:16). O projeto só organiza o modo Editar: o aluno não o vê.
- **Visualizar | Editar (professor, nas Academies dele, e master):** no modo Editar a mesma página ganha os botões de criar, editar, ordenar, ativar e excluir. Tudo é feito por modais, com microfone em todos os campos de texto e ✦ em título, resumo, descrição, conteúdo e hashtags.
- **Assistente de IA (modo Editar):** o botão **✦ IA** abre um chat, com microfone e anexos, que faz a gestão em massa da Academy aberta, e só dela: cria projetos, cursos, categorias, módulos e aulas numa tacada (até 200 itens por chamada), edita qualquer campo de muitos itens, cria e edita produtos, clona, reordena e muda de lugar, põe capas e anexos vindos do chat e exclui (sempre com confirmação na tela). Recebe a estrutura com o que está vazio em cada item e o formulário que estiver aberto, que também sabe preencher sem salvar. A duração dos vídeos é lida do próprio YouTube. **Desfazer** volta o que foi criado, editado, clonado e organizado no último pedido (exclusões e arquivos não; o histórico fica na memória do servidor e some se ele reiniciar). Usa a chave, o modelo e o prompt do assistente de quem está usando.
- **Clonar:** botão em todos os níveis. Copia o item e tudo o que há dentro (textos, capas, vídeos e anexos, com arquivos próprios), logo depois do original. Não leva matrículas, progresso nem comentários.
- **Ativo ou inativo:** categoria e módulo inativos ficam cinza, com cadeado. O servidor também recusa aulas, anexos e comentários deles.
- **Acesso:** o aluno abre só os cursos liberados para ele em **Alunos** ou, pelo master, em **Usuários**; os demais das Academies dele aparecem como vitrine, com as ofertas que os liberam. O cadastro público não dá acesso.
- **Produtos (modo Editar):** o que se vende. Um produto libera um ou mais cursos, e o mesmo curso pode estar em vários (avulso e combo). Tem textos, hashtags e capas (headline, feed e story) que podem ser aproveitados do curso, valor, desconto em % ou R$, fim da oferta (horário de Brasília; depois dele volta o valor cheio), condição de pagamento, links do checkout e da landing page, prazo de acesso (vitalício ou em dias), garantia, selo e ativo/inativo. **Criar produto**, ao lado de cada curso, já traz os dados dele. O aluno vê a oferta na página do curso bloqueado. O pagamento acontece no checkout de fora, sem integração: quem libera é o professor ou o master.
- **Liberar a compra:** em **Alunos** (ou em **Usuários**), o botão do produto marca os cursos e calcula o prazo, sem encurtar um acesso maior que a pessoa já tenha. Cada curso tem a sua data (vazia = vitalício). Vencido o prazo, o curso volta a ficar bloqueado e o progresso continua guardado.
- **Endereços:** `/membros/<projeto>/<curso>/<categoria>/<módulo>/<aula>`, gerados do título. Mudar o título não muda o endereço; para isso há um campo no modal.
- **Vídeo:** YouTube (público ou não listado). Vimeo, Panda Video e Bunny são reconhecidos, mas ainda não aceitos: cada um entra como um adaptador em `components/membros/video.js`. Os controles ficam abaixo da imagem porque as regras do YouTube não permitem nada na frente do player.
- **80%:** contam segundos diferentes do vídeo (pular ou rever não soma), limitados pelo tempo real a até 2x. Ao chegar a 80% a aula é concluída sozinha; antes disso não dá para marcar. Sair da aba pausa o vídeo e a contagem. O botão **Alunos** de cada curso mostra quanto cada um assistiu. Nenhum player embutido impede por completo que alguém simule o tempo com um programa.
- **Anexos da aula:** texto, Markdown, CSV, PDF, planilhas, documentos e áudio, até 25 MB cada. **Comentários:** dois níveis, com áudio, texto ou PDF; as respostas aparecem no sino.
- Código: `lib/membros*.js`, `app/api/membros/`, `app/membros/`, `components/membros/`. Tabelas `membros_*`; arquivos em `uploads/membros/`.

### Aplicativo Android do aluno

O app fica em `mobile/` (Capacitor) e abre o `/membros` publicado. Como gerar o APK: [mobile/README.md](mobile/README.md). No aplicativo o aluno só vê a Academy, sem preço nem link de compra; o usuário master vê todas as Academies e todos os cursos. A coluna `membros_videos.formato` (`16:9` ou `9:16`) vem da Bunny e decide se a tela cheia gira o aparelho.

## Landing Pages (gerador com IA)

Quinta ferramenta, em `/landing-pages`: a pessoa cadastra a oferta, escolhe as seções e constrói a página conversando com a IA. É um produto à parte: ninguém tem acesso até o master liberar em **Usuários**. Cada um vê só as suas páginas.

- **Cadastro:** título, descrição, briefing, informações extras, hashtags, seções, vídeo do YouTube, anexos (imagem, PDF e texto, 25 MB cada), endereço, prompt e design prompt. São 11 seções prontas (headline, CTAVSL, benefícios, como funciona, depoimentos, preços, quem somos, perguntas frequentes, garantia, formulário e chamada final), e dá para criar outras.
- **Briefing:** modal próprio, aberto no cadastro ou na barra da página, com dez perguntas (produto, público, problema, oferta, ação única, origem do tráfego, provas reais, objeções, marca e onde vai rodar). Todos os campos são opcionais, com microfone e ✦. Só os preenchidos entram no prompt da IA daquela página, em todo pedido; “nenhuma” em provas impede depoimentos e números.
- **O que vai para a IA:** em ordem de importância, o pedido no chat, o **briefing**, os **dados da página** (cadastro, vídeo, seções, anexos, notepad e prompts da página) e o **prompt padrão** (regras do sistema e prompts gerais). Em conflito vale o de cima, e nada disso libera inventar preços, depoimentos ou garantias. Numa página nova, as ferramentas de escrita recusam até a IA abrir todos os anexos. **Ver o que vai para a IA**, no cadastro, mostra os blocos como serão enviados. Sem produto, público ou ação única no briefing, a tela avisa, mas não impede de gerar.
- **Vídeo (HVLS e CTAVSL):** o link do YouTube fica no cadastro. **HVLS** mostra o texto da Headline à esquerda e o vídeo à direita, no lugar da imagem (desligar traz a imagem de volta). **CTAVSL** é uma seção com o vídeo e um botão abaixo, com texto, link, cores e momento: ativo na hora ou só no fim do vídeo. Nada disso usa a IA. O visitante vê a capa e um play; o vídeo toca sem os comandos do YouTube, clicar nele pausa, e ao pausar ou terminar volta a capa, para não aparecerem título e sugestões. A **barra de avanço** (opcional) não é linear: anda mais rápido no começo e completa no fim, sem mostrar tempo. Aceita vídeo público ou não listado, e Shorts na vertical. O player entra onde o HTML tiver `<div data-lp-video></div>`.
- **Tela:** ao abrir uma página, a sidebar recolhe (o ☰ reabre a lista) e ela aparece renderizada, em tamanho de computador ou celular, com um botão para abrir em nova aba. **✦ IA** abre o chat; o ícone acima dele abre o **notepad** flutuante, com anotações (a IA as lê em todo pedido), requisitos com nota e ranking, e o HTML por seção, que pode ser editado, copiado e baixado.
- **Refinar:** o botão ao lado de **Publicar** põe um lápis em cada texto da prévia, no fim do bloco; num parágrafo com dois textos, são dois lápis lado a lado. Clicar abre um modal com microfone e ✦, e **Salvar** troca só aquele texto, sem usar a IA. Em branco, o texto sai da página. Desligar o botão tira os lápis. A página de antes fica em **Versões**.
- **Editar uma parte:** em **Seções**, “Editar com IA” põe aquela seção em foco no chat. Ali também se ordena, oculta e exclui.
- **Versões:** a página é guardada antes de cada pedido à IA e de cada edição no código (últimas 30). **Desfazer** no chat volta o último pedido.
- **Situação:** rascunho (só quem criou vê), privada (link e senha) ou pública. Toda página nasce rascunho. Conta bloqueada ou sem a ferramenta tira as páginas do ar, sem apagar nada.
- **Formulários:** os envios ficam em **Contatos**, com exportação em CSV. Há limite por IP e um campo-armadilha contra robôs.
- **IA (⚙ Configurar IA):** usa a chave cadastrada na ferramenta; sem ela, a do assistente da pessoa; sem nenhuma, **a do assistente do master mais antigo, que paga o consumo** (registrado por pessoa em Saldo de IA). O modelo é o Haiku 5.5; só o master ou quem tem chave própria troca. A IA não publica nem muda senha, endereço ou domínio, e deixa marcadores como `[inserir depoimento]` no lugar do que não sabe. A tela avisa se sobrou algum antes de publicar.
- **Segurança:** a página sai no mesmo domínio do sistema, então o HTML dela nunca executa JavaScript: o CSP só libera o script do próprio sistema (menu, contador, carrossel e animações, por atributos `data-lp-*`). Formulários só enviam para o endereço da própria página e vídeos só vêm do YouTube e do Vimeo. Visitantes recebem apenas as imagens usadas na página; PDFs e textos, nunca.
- Código: `lib/landing*.js`, `app/landing-pages/`, `app/landingpage/[slug]/`, `app/api/landing/`, `components/landing/`. Tabelas `landing_*`; arquivos em `uploads/landing/`.

### Domínio próprio de uma landing page

Preencher o domínio em **Publicação** faz o sistema responder por ele, mas cada domínio precisa ser ativado uma vez no servidor:

1. No DNS do domínio, crie um registro `A` (e outro para `www`, se quiser) apontando para o IP do servidor.
2. No nginx, crie um `server` para ele, com o mesmo `proxy_pass` do sistema. O cabeçalho `Host` é obrigatório: é por ele que a página é encontrada.

   ```nginx
   server {
     listen 80;
     server_name minhamarca.com.br www.minhamarca.com.br;
     location / {
       proxy_pass http://127.0.0.1:3000;   # a mesma porta usada no server do sistema
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
3. `sudo nginx -t && sudo systemctl reload nginx`, e depois `sudo certbot --nginx -d minhamarca.com.br -d www.minhamarca.com.br` para o HTTPS.

Nesse domínio só existe a landing page: login, API e as páginas de outras pessoas respondem 404. A página continua abrindo também em `/landingpage/<endereço>`.

## API

| Método e rota | Função |
|---|---|
| `POST /api/auth/register · login · logout · forgot · reset · verify`, `GET /api/auth/me` | autenticação |
| `GET/POST /api/admin/usuarios` · `PATCH/DELETE /api/admin/usuarios/:id` | (master) usuários: listar, criar, editar ou bloquear (`{ bloqueado }`) e excluir |
| `GET/POST /api/admin/saldo` · `DELETE /api/admin/saldo/:id` | (master) saldo de IA: resumo, informar saldo ou lançamento (`{ provedor, tipo, valor, observacao?, desde? }`) e apagar um registro |
| `GET /api/funcionalidades/:ferramenta` · `PATCH …/:id` | funcionalidades futuras de uma ferramenta (`roadmap`, `kanban`, `membros` ou `landing`) ou de segurança (`seguranca`, só o master); marcar como feita `{ checked }` ou editar os campos (master) |
| `POST /api/funcionalidades/:ferramenta/sugerir` | (master) proposta da IA para um campo do modal de edição `{ campo, valor, contexto }` |
| `GET/PUT/DELETE /api/smtp` · `POST …/teste` | SMTP próprio de quem está logado; o teste vai para o e-mail da própria pessoa |
| `GET/PUT/DELETE /api/admin/smtp` · `POST …/teste` | (master) SMTP do sistema; DELETE volta ao `.env` |
| `GET/POST /api/admin/funcionalidades` | (master) totais, ou o arquivo com `?arquivo=1` (sem as de segurança) ou `?arquivo=seguranca` (só elas); importar o arquivo, ou só contar com `?previa=1` |
| `GET /api/admin/tables[/nome]` | (master) tabelas do banco e seus dados |
| `GET/POST /api/projects` | listar / criar projetos do usuário logado |
| `GET/PATCH/DELETE /api/projects/:id` | ler (com nós) / renomear ou salvar visão / excluir |
| `POST /api/projects/:id/nodes` | criar nó `{ node, after? }` |
| `PATCH /api/projects/:id/nodes` | atualizar nós em lote `{ patches }` |
| `PUT /api/projects/:id/nodes` | substituir o mapa inteiro (snapshot) |
| `DELETE /api/projects/:id/nodes/:nid` | excluir nó e seu ramo |
| `POST /api/projects/:id/import` | importar mapa (só em projeto zerado) |
| `GET /api/projects/:id/conteudo` · `GET/PUT/DELETE …/conteudo/:bloco` · `GET …/conteudo/:bloco/arquivo/:id` | conteúdo do bloco (PUT é multipart: `titulo`, `descricao`, `palavras_chave`, `corpo`, `remover`, `arquivos`; campo não enviado é mantido) e download dos arquivos |
| `POST /api/ai/conteudo` | (IA) propõe o texto do conteúdo de um bloco |
| `GET/PUT/DELETE /api/ai/settings` | (IA) preferências e chave da API do usuário (a chave nunca é devolvida) |
| `POST /api/ai/test` | (IA) testa a chave e o modelo salvos |
| `POST /api/ai/chat` | (IA) um passo do agente, em streaming (SSE) |
| `GET /api/kanban` · `POST /api/kanban/quadros` · `GET/PATCH/DELETE /api/kanban/quadros/:id` | (Kanban) listar, criar, ler (`?desde&ate`, instantes ISO), alterar e excluir quadros |
| `POST /api/kanban/quadros/:id/cards` · `GET/PATCH/DELETE /api/kanban/cards/:id` | (Kanban) cards; POST e PATCH são multipart: `dados` (JSON) e `arquivos` |
| `POST /api/kanban/cards/:id/mover` | (Kanban) `{ status, antesDe? }`: etapa e posição |
| `GET /api/kanban/vinculos[?mapa=id]` · `POST /api/kanban/vinculos` · `DELETE /api/kanban/cards/:id/vinculo` | (Kanban) cards vinculados a um mapa ou aos roadmaps do usuário; enviar (`{ quadro, status, tipo: 'mapa', projeto, no }` ou `{ …, tipo: 'roadmap', item }`); desvincular |
| `POST /api/kanban/sugerir` | (Kanban, IA) proposta para um campo: `{ campo, valor, contexto, evitar, quadro? }` |
| `GET/PATCH/DELETE /api/kanban/quadros/:id/share` · `POST …/invites` | (Kanban) visibilidade, papéis e convites |
| `GET /api/membros` · `GET /api/membros/aulas/:id` · `GET /api/membros/modulos/:id` | (Academy) árvore com o progresso de quem pede; aula e texto do módulo, só com acesso |
| `POST /api/membros/aulas/:id/progresso` · `POST …/concluir` | (Academy) trecho assistido `{ de, ate, posicao }`; `{ concluida }` |
| `GET/POST /api/membros/aulas/:id/comentarios` · `DELETE /api/membros/comentarios/:id` · `GET/POST /api/membros/avisos` | (Academy) comentários e sino |
| `POST /api/membros/itens/:nivel` · `GET/PATCH/DELETE …/:id` · `POST …/:id/mover` · `POST …/:id/clonar` | (Academy, professor) cadastro; multipart: `dados` (JSON, com `area` em projeto e produto novos), `capa`, `headline`, `feed`, `story` e `arquivos`. `:nivel` também pode ser `produto` |
| `GET /api/membros/produtos` | (Academy, professor) os produtos das Academies que administra |
| `GET /api/membros/areas` · `PATCH …/:id` | (Academy) as Academies que a pessoa abre; nome, endereço e headline, para quem administra (JSON, ou multipart `dados` + `headline` com a capa) |
| `GET/POST /api/membros/alunos` · `PATCH/DELETE …/:id` · `POST …/:id/convite` | (Academy, professor) alunos de uma Academy (`area`) |
| `GET/POST /api/admin/areas` · `PATCH/DELETE …/:id` | (master) Academies: `{ nome, slug, ativo, titulo, categoria, resumo, descricao, vincular: [ids], desvincular: [ids] }`; com a capa, multipart `dados` + `headline` |
| `GET/POST /api/membros/ia` · `POST /api/membros/ia/desfazer` | (Academy, professor) assistente: estado para a IA, ferramentas em lote `{ name, input, run, area, medidas }` e desfazer `{ run }` |
| `GET /api/membros/relatorio/:curso` · `POST /api/membros/sugerir` | (Academy, professor) quanto cada aluno assistiu; proposta da IA |
| `GET /api/landing` · `GET/PUT /api/landing/config` · `POST /api/landing/config/testar` · `POST /api/landing/sugerir` | (Landing) lista e configuração; IA da ferramenta (a chave nunca é devolvida); proposta para um campo |
| `POST /api/landing/paginas` · `GET/PATCH/DELETE /api/landing/paginas/:id` | (Landing) páginas: dados, situação, senha, endereço, domínio, CSS e anotações |
| `POST/PUT …/:id/secoes` · `PATCH/DELETE …/secoes/:sid` · `PUT …/requisitos` · `PUT …/avaliacao` | (Landing) seções e ordem; requisitos e notas |
| `GET/POST …/:id/versoes` · `POST …/versoes/:vid` · `POST …/arquivos` · `GET/DELETE …/arquivos/:fid` | (Landing) versões (guardar e restaurar) e anexos |
| `GET/PUT …/:id/contatos` · `DELETE …/contatos/:cid` · `GET …/contatos/csv` | (Landing) contatos recebidos: ler, marcar como lidos, excluir e exportar |
| `GET /landingpage/:slug` · `POST …/contato` · `POST …/senha` · `GET …/arquivo/:id` | (público) a página publicada, o envio do formulário, a senha e as imagens |
| `GET /api/ai/usage` · `POST /api/ai/run-end` | (IA) consumo de tokens do usuário · aviso de como o prompt terminou |

## Estrutura

```
app/            páginas e rotas de API (Next.js)
components/     MindMap.jsx — editor (canvas, pan/zoom, seleção, menu) · AiAssistant.jsx — chat e setup da IA
components/ai/  agent.js (streaming e laço de ferramentas) · executor.js (ferramentas + cursor) · content.js (conteúdo dos blocos) · screenshot.js (print)
lib/ai.js       IA: chave criptografada, preferências, cliente Anthropic · lib/ai-tools.js — ferramentas e prompt de sistema
lib/mm-core.js  funções puras do mapa (layout, linhas, posicionamento)
lib/db.js       SQLite: esquema, CRUD e validação
Dockerfile, docker-compose.yml
```
