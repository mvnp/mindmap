@AGENTS.md

## Atalho "commit PR dev"

Quando o usuário digitar **"commit PR dev"**, execute em sequência, sem confirmar cada etapa:

1. Criar o commit das mudanças da tarefa (arquivos adicionados pelo nome, mensagem em português, nunca `--no-verify`/`--amend` sem pedido explícito).
2. `git push` da branch atual.
3. Abrir um Pull Request da branch atual para **`desenvolvimento`** (`gh pr create --base desenvolvimento`). Não fazer o merge.

Se a branch atual for `desenvolvimento` ou `main`, se o PR já existir ou se houver conflito, pare e avise.

## Atalho "commit PR dev to main"

Quando o usuário digitar **"commit PR dev to main"**, execute o fluxo completo até a produção. O próprio comando **é a autorização** para todas as etapas, inclusive os dois merges e o deploy: não pergunte antes de cada uma.

**Pré-condição: nenhum conflito entre as branches envolvidas.** Antes de qualquer push ou PR:

- O diretório de trabalho não pode ter conflito nem merge pendente (`git status` sem `UU`/`AA`).
- `npx next build` precisa compilar sem erro.
- Depois do commit local, rodar `git fetch origin` e simular os dois merges num worktree descartável, fora do diretório de trabalho, sem publicar nada:
  1. branch atual em cima de `origin/desenvolvimento`;
  2. o resultado disso em cima de `origin/main`.
- Havendo **qualquer** conflito: **não faça push, PR nem merge.** Remova o worktree, informe as branches e os arquivos em conflito e pare. Não resolva o conflito por conta própria.

Passos:

1. Criar o commit das mudanças (mesmas regras do atalho "commit PR dev"; nunca incluir `.env`, banco ou `uploads`).
2. `git push` da branch atual.
3. Abrir o PR da branch atual → **`desenvolvimento`** e fazer o merge (`gh pr merge --merge`).
4. Abrir o PR **`desenvolvimento` → `main`** e fazer o merge. O push em `main` dispara o workflow "Deploy to AWS EC2", que publica em produção.
5. Acompanhar o deploy até terminar e reportar os PRs, os merges e o resultado do Actions.

Antes de cada merge, confirme no GitHub `mergeable = MERGEABLE` e `mergeStateStatus = CLEAN` (espere enquanto estiver `UNKNOWN` ou `UNSTABLE` com verificação ainda rodando, como a do GitGuardian; verificação que falhou para o fluxo). Faça a conferência e o merge em comandos separados, para o merge não rodar quando a conferência falhar.

Pare e avise o usuário, em vez de seguir, se: a pré-condição falhar; a branch atual já for `desenvolvimento` ou `main`; algum PR não puder ser mesclado; a `desenvolvimento` tiver commits de outras tarefas que ainda não estão na `main` (iriam juntos para produção); ou o deploy falhar.
