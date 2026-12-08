# Plano 002 — Implementar o login do usuário convidado

- Spec: specs/002-login-convidado/spec.md

## Abordagem

A entrega nasce em dois lugares que a spec já nomeia. No NestJS (`back-end`) entra `POST /v1/auth/login`. No Next.js (`front-end`) entram a tela de login e as duas homes que o indicador `has_registration` escolhe. O schema é o da spec 001, já escrito em `db/migrations/001-tabelas-v1.sql`. Esta entrega não grava DDL.

A rota lê `users.email`, `users.password_hash` e a existência de linha em `registrations` para o `user_id`. A leitura é SQL parametrizado pelo driver `pg`, no módulo do login. A escolha de ORM permanece fora desta entrega, como a spec fixou. A rota não insere, não atualiza e não apaga.

O corpo passa por um schema estrito antes de qualquer consulta. E-mail ou senha ausentes ou vazios, e-mail fora do formato dos exemplos da spec, e campo que o contrato não lista respondem **400** `validation_error` com as frases da spec. Só um corpo aceito chega à comparação. A comparação usa `PasswordHasher.verify` com o hash encontrado ou, se não houver linha, com o hash ausente, e em seguida decide. Conta inexistente e senha que não confere saem pelo mesmo **401**, sem `error.fields` e sem `token`.

O sucesso responde **200**, com `token` string opaca não vazia e `has_registration`. O handler devolve só esses dois campos. `has_registration` é o `EXISTS` em `registrations` daquele `user_id`. A rota não lê `Authorization`.

O filtro do envelope `{ error: { code, message, fields? } }` fica registrado no módulo, junto com o pipe de validação, para o processo HTTP e a prova enxergarem o mesmo corpo. As frases do contrato substituem o texto padrão do Nest.

No cliente, `/` é o login. Os dois campos preenchidos disparam `POST /v1/auth/login` no mesmo origin: o Next encaminha `/v1` ao Nest. O **200** é guardado no `sessionStorage`, na chave `confere.login`, como JSON com `token` e `has_registration`. A navegação abre `/home`. Essa página mostra o marcador **Home vazia** ou **Home com cadastro**, conforme o booleano guardado, e nada do conteúdo que a spec deixou fora. Sem a chave, `/` e `/home` mostram o login. Falha de credencial ou de validação não grava a chave. Criar conta e esqueci a senha não têm controle na tela.

A prova HTTP dos cenários 1 a 8 sobe o Nest em memória, com Supertest, sobre um banco vazio que recebeu o SQL da spec 001. A prova dos cenários 9 a 15 abre esse mesmo Nest na porta 3000, com o mesmo hasher, e o Next na porta 3001.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `back-end/package.json`, `back-end/package-lock.json` | Entram `pg`, `zod` e `@nestjs/authentication`. |
| `back-end/src/app.module.ts` | Importa o módulo de login, o pipe do schema e o filtro do envelope. |
| `back-end/src/auth/auth.module.ts` | Módulo da rota. Registra `PasswordHasher`. |
| `back-end/src/auth/auth.controller.ts` | `POST v1/auth/login` com status **200**. |
| `back-end/src/auth/auth.service.ts` | Compara a senha, lê o cadastro e emite o token. |
| `back-end/src/auth/login.schema.ts` | Corpo estrito de `email` e `password`, com as frases da spec. |
| `back-end/src/auth/auth.repository.ts` | SQL de `users` e de `EXISTS` em `registrations`. O hash não sai daqui para o JSON. |
| `back-end/src/http/contract-exception.filter.ts` | Envelope `error.code`, `error.message` e, na validação, `error.fields`. |
| `back-end/test/auth-login.e2e-spec.ts` | Prova HTTP dos cenários 1 a 8. |
| `front-end/app/page.tsx` | Tela de login. O formulário é cliente, ao lado ou nesta página. |
| `front-end/app/home/page.tsx` | Marcador da Home vazia ou da Home com cadastro. |
| `front-end/next.config.ts` | Encaminha `/v1` ao Nest. |

Permanecem intocados: `specs/002-login-convidado/spec.md`, `specs/001-tabelas-v1/`, `db/migrations/001-tabelas-v1.sql`, `docs/modelo-banco.md`, `docs/documentacao-endpoints.md`, `docs/documento-requisitos.md`, `docs/prd.md`, `docker-compose.yml`, `.env.example`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts`, `front-end/app/layout.tsx`. Não entram migration, tabela, entidade de ORM, seed de convite, logout, renovação, nem rota de cadastro, CEP, arquivo ou envio.

## Decisões técnicas

- A leitura fica no driver `pg`, com SQL parametrizado, porque a spec tira a escolha de ORM desta entrega e o schema já está no arquivo da spec 001. O pool abre na consulta do login. `GET /` de exemplo continua na raiz: o caminho `v1/auth/login` mora no controller do login.
- `password_hash` é o formato de `PasswordHasher` (`@nestjs/authentication`, scrypt). A spec não nomeia o algoritmo; os cenários só exigem que a senha confira. A prova grava o hash com o mesmo objeto que verifica. O custo na prova é `logN: 10`, por substituição do provider. O processo da prova HTTP e o processo que o navegador chama usam essa substituição. O hash não entra no JSON e a rota não o regrava.
- O `token` é string opaca gerada no processo (`crypto.randomBytes`), sem linha nova e sem prazo lido pela prova. A spec não publica duração nem forma interna, e os cenários desta entrega não conferem o token em outra rota. O cliente guarda o par devolvido no `sessionStorage`, chave `confere.login`. A Home não chama `GET /v1/registrations/me`.
- E-mail no servidor: ausente ou `""` produz só `Campo obrigatório.` Formato aceito pelos exemplos da spec: um `@`, parte local não vazia, domínio com um ponto (`convidado@exemplo.com`, `ausente@exemplo.com`). `sem-arroba` produz `E-mail inválido.` A prova não envia outros endereços. Com os dois campos preenchidos, a tela mostra a mensagem que o **400** devolve.
- O envio na tela fica desabilitado enquanto e-mail ou senha forem `""`. O `POST` desses casos não sai. Criar conta e esqueci a senha não são desenhados.
- O Next da prova escuta **3001** e encaminha `/v1/:path*` para `http://localhost:3000`. O Nest da prova do navegador escuta **3000**.
- O banco da prova é `confere_login_prova`, criado vazio no `postgres:18` do compose, com o SQL da spec 001 aplicado uma vez. `DATABASE_URL` da prova aponta para ele. O banco `confere` do volume não entra.

## Prova

Servidor de dados: `postgres:18` do compose, com `SHOW server_version_num` maior ou igual a `130000`. Cada cenário HTTP monta o próprio Dado antes do `POST` e não herda linha deixada por outro cenário. O hasher da prova é `PasswordHasher` com `logN: 10`. A conta, quando o Dado a cita, entra por `INSERT` em `users` com `email` e `password_hash` gerado por esse hasher para `senha-exemplo`. O cenário 2, e só ele entre os que criam cadastro, também insere `registrations` com esse `user_id` e `truth_declared_at` preenchido. Ao terminar, `DROP DATABASE confere_login_prova`.

A prova HTTP é Vitest e Supertest em `back-end/test/auth-login.e2e-spec.ts`, com `app.init()` e sem porta. O cabeçalho dos corpos é `Content-Type: application/json`.

A prova de tela sobe esse Nest na porta 3000, com o mesmo hasher e o mesmo banco, e o Next na porta 3001. O navegador usa `http://localhost:3001`. Cada cenário de tela começa sem a chave `confere.login`.

### Cenário 1 — Login sem cadastro salvo

Dado montado: um `users` com `convidado@exemplo.com` e nenhuma linha em `registrations`. `POST /v1/auth/login` com `{"email":"convidado@exemplo.com","password":"senha-exemplo"}`, sem `Authorization`. A resposta é **200**. `token` é string não vazia, `has_registration` é `false`. O JSON serializado não contém as chaves `password`, `password_hash` nem `storage_key`, e não contém o texto `senha-exemplo`.

O mesmo corpo com `Authorization: Bearer invalido` responde **200** e `has_registration` `false`.

A contagem de `users` continua 1 e a de `registrations` continua 0.

### Cenário 2 — Login com cadastro salvo

Dado montado: a conta do cenário 1 e uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido. Antes do `POST`, a prova lê `id`, `user_id`, `truth_declared_at`, `created_at` e `updated_at` dessa linha. O mesmo `POST` do cenário 1 responde **200**, com `token` string não vazia e `has_registration` `true`, sem as chaves e sem a senha citadas no cenário 1. A leitura da linha devolve os mesmos cinco valores. A contagem de `users` continua 1.

### Cenário 3 — Senha que não confere

Dado montado: a conta do cenário 1. A prova lê `email`, `password_hash` e `updated_at`. `POST` com esse e-mail e `password` `outra-senha`. A resposta é **401**. `error.code` é `invalid_credentials`, `error.message` é `E-mail ou senha inválidos.`, a chave `error.fields` não existe e a chave `token` não existe. A segunda leitura de `users` devolve os mesmos três valores.

### Cenário 4 — Conta inexistente, mesma resposta

Dado montado: não existe `users.email = ausente@exemplo.com`. `POST` com `{"email":"ausente@exemplo.com","password":"senha-exemplo"}`. A resposta é **401**, com o mesmo `error.code` e a mesma `error.message` do cenário 3, sem `error.fields`. O corpo serializado é o desse **401** e não traz outra frase no lugar da mensagem. A contagem de `users` não aumenta.

### Cenário 5 — E-mail e senha vazios ou ausentes

Dado montado: a conta do cenário 1. `POST` com `{"email":"","password":""}` responde **400**. `error.code` é `validation_error`, `error.message` é `Há campos inválidos.`, e `error.fields` contém `email` e `password`, cada um com `message` `Campo obrigatório.` O status não é **401**.

`POST` com `{}` devolve o mesmo status, o mesmo `error.code`, a mesma `error.message` e esses dois campos com a mesma `message`.

### Cenário 6 — E-mail sem formato válido

Dado montado: a conta do cenário 1. `POST` com `{"email":"sem-arroba","password":"senha-exemplo"}` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `email` com `message` `E-mail inválido.` O status não é **401** e não há `token`.

### Cenário 7 — Senha vazia com e-mail preenchido

Dado montado: a conta do cenário 1. `POST` com `{"email":"convidado@exemplo.com","password":""}` responde **400**, `validation_error`, e `error.fields` inclui `password` com `message` `Campo obrigatório.` O status não é **401**.

### Cenário 8 — Campo que o contrato não lista

Dado montado: a conta do cenário 1, sem linha em `registrations`. A prova anota as contagens e o `password_hash`. `POST` com `email`, `password` `senha-exemplo` e o campo `extra`. A resposta é **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.` Não há `token`. As contagens e o `password_hash` permanecem.

### Cenário 9 — Tela abre a Home vazia

Dado montado no banco da prova: a conta do cenário 1. Navegador em `http://localhost:3001/`, sem `confere.login`. A pessoa preenche `convidado@exemplo.com` e `senha-exemplo` e aciona o envio. A rede mostra `POST /v1/auth/login` e o **200**. A chave `confere.login` guarda o `token` desse corpo e `has_registration` `false`. A tela aberta é a Home vazia. O marcador da Home com cadastro não aparece. Nesse fluxo a rede não chama `GET /v1/registrations/me`, `GET /v1/postal-codes`, `POST /v1/registrations`, `GET /v1/files` nem `GET /v1/registrations/me/email-sends`.

### Cenário 10 — Tela abre a Home com cadastro

Dado montado: a conta do cenário 2. Navegador no login, sem a chave. E-mail e senha que confere, envio. A chave guarda o `token` do **200** e `has_registration` `true`. A tela aberta é a Home com cadastro. O marcador da Home vazia não aparece.

### Cenário 11 — Tela bloqueia e-mail ou senha vazios

Navegador no login, sem a chave. Três tentativas de envio: e-mail vazio, senha vazia, os dois vazios. Em cada uma o controle de envio permanece desabilitado, a rede não mostra `POST /v1/auth/login`, a URL continua no login e `confere.login` não existe.

### Cenário 12 — Tela indica e-mail inválido

Navegador no login, sem a chave. E-mail `sem-arroba`, uma senha preenchida, envio. A tela continua no login, `confere.login` não existe, e o texto visível é `E-mail inválido.`

### Cenário 13 — Tela não revela se a conta existe

Dado montado: a conta do cenário 1 e a ausência de `ausente@exemplo.com`. Navegador no login, sem a chave. Primeiro envio: `convidado@exemplo.com` e `outra-senha`. Segundo envio, depois de continuar sem chave: `ausente@exemplo.com` e `senha-exemplo`. Nos dois a tela permanece no login, sem `confere.login`, e o texto visível é o mesmo, `E-mail ou senha inválidos.`

### Cenário 14 — Sem sessão, a entrada é o login

Navegador sem `confere.login`. Abrir `http://localhost:3001/` mostra o login. Os marcadores Home vazia e Home com cadastro não aparecem. Abrir `http://localhost:3001/home` no mesmo estado também mostra o login, e os dois marcadores não aparecem.

### Cenário 15 — Criar conta e esqueci a senha

Dado montado: a tela de login e a conta do cenário 1. A prova lê `password_hash` e a contagem de `users`. Na tela não há controle de criar conta nem de esqueci a senha. A visita não chama rota de criar conta nem de recuperar senha. Ao fim, a contagem de `users` é a mesma, o `password_hash` lido é o mesmo, `confere.login` não existe e a Home não abriu.

A definição de pronto fecha com o diff desta entrega: nele estão o `POST /v1/auth/login` e a tela de login com as duas homes marcadas. Não estão schema, migration, tabela de sessão, seed de convite, logout, renovação, checklist, **Iniciar cadastro**, seções, status, histórico, download, nem as rotas autenticadas que a spec listou fora de escopo.

## Ordem

1. Acrescentar `pg`, `zod` e `@nestjs/authentication`, e gravar o módulo de login, o schema do corpo, o SQL e o filtro do envelope.
2. Gravar a tela de login, o marcador das duas homes e o encaminhamento de `/v1` no Next.
3. Subir o `postgres` do compose, criar `confere_login_prova` vazio e aplicar `db/migrations/001-tabelas-v1.sql`.
4. Executar os cenários 1 a 8 no Supertest, com o hasher `logN: 10`.
5. Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários 9 a 15 no navegador.
6. Rodar de novo o e2e já existente de `GET /` e apagar `confere_login_prova`.

## Riscos

- **Authorization no login.** Um guard global que rejeita Bearer inválido antes do handler transforma o segundo `POST` do cenário 1 em **401**. Esta entrega não registra esse guard. A rota segue sem ler `Authorization`. Se o provider de `PasswordHasher` só existir com o módulo que instala o guard, a implementação para e relata isso, com o cenário 1 ainda exigindo **200**.
- **Custo do hash.** O padrão do pacote gasta cerca de 0,3 s e 128 MiB por comparação. A prova substitui por `logN: 10` e grava o `INSERT` com esse objeto. Hash de outro algoritmo, ou o hasher padrão verificando hash barato, faz o cenário 1 cair em **401**. Os dois processos da prova usam a mesma substituição.
- **Status 201.** `@Post()` sem código explícito responde 201. O handler do login fixa **200**. Sem isso o cenário 1 reprova.
- **Campo `extra`.** Objeto que descarta chave desconhecida autentica o cenário 8 e entrega `token`. O schema é estrito e a falha ocorre antes da comparação.
- **Frases do Nest.** O corpo padrão `{ statusCode, message, error }` reprova os cenários 3 a 8. O filtro no módulo reescreve validação e credencial para o envelope da spec, com `Campo obrigatório.` e `E-mail inválido.` no lugar do texto do schema. Pipe ou filtro só em `main.ts` não entram na prova HTTP, porque o app de teste não executa `main.ts`.
- **Vazio antes do formato.** `""` tem de ser `Campo obrigatório.`, e o cenário 5 reprova se o mesmo campo também sair como `E-mail inválido.`
- **Escrita no login.** `needsRehash` que atualize `password_hash` faz o cenário 3 deixar de ver a linha como estava. A rota só lê.
- **Banco.** O volume `confere_postgres_data` pode já ter objetos em `confere`. A prova só usa `confere_login_prova`. Sessão aberta nesse banco impede o `DROP DATABASE`; as sessões fecham antes. Duas provas ao mesmo tempo no mesmo nome se atropelam; corre uma por vez.
- **Portas.** Nest e Next, os dois em 3000, impedem a prova de tela. O Next da prova fica em 3001 e o encaminhamento aponta para o Nest em 3000. Sem o encaminhamento, o navegador não completa os cenários 9 a 13.
- **Homes.** Marcador com checklist, **Iniciar cadastro**, seções, status, histórico ou download implementa item fora de escopo. A prova dos cenários 9, 10 e 14 olha o marcador e a rede.
- **Convite futuro.** Conta gravada com outro formato de `password_hash` não confere neste login. Esta entrega não cria a conta; a prova cria a dela com o hasher dela.
