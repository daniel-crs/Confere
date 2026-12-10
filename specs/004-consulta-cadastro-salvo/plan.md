# Plano 004 — Implementar a consulta do cadastro salvo

- Spec: specs/004-consulta-cadastro-salvo/spec.md

## Abordagem

A entrega completa a consulta no NestJS (`back-end`) e substitui o marcador da Home com cadastro no Next.js (`front-end`), em cima do que a spec 003 já deixou: sessão em memória, `SessionGuard`, filtro de envelope, `RegistrationView` do `POST`, `FileStore` no diretório do processo, `readOwn` que hoje só resolve o **404**, e o stub `RegisteredHome` em `front-end/app/home/page.tsx`. Não grava DDL. A leitura usa SQL parametrizado pelo driver `pg`. Não entra ORM.

`GET /v1/registrations/me` passa a serializar o objeto Cadastro quando existe linha em `registrations` para o `user_id` da sessão. O **404** sem cadastro permanece o da 003. A leitura não altera `registrations`, filhos, `files` nem `email_sends`. `email_send_status` deixa de ser fixo em `not_sent` nessa leitura: deriva das linhas de `email_sends` daquele `registration_id` — zero linhas → `not_sent` e `last_sent_at` `null`; uma ou mais → `sent` e `last_sent_at` igual ao maior `sent_at`. O JSON é o mesmo contrato do **201** do `POST`: sem senha, `password_hash`, `storage_key` nem id de tabelas filhas; `download_path` continua `/v1/files/{id}`.

`GET /v1/registrations/me/email-sends` entra no mesmo controller de cadastro, atrás do mesmo `SessionGuard`. Sem cadastro responde o mesmo **404** `Cadastro não encontrado.` Com cadastro responde **200** com `email_sends` ordenado por `sent_at` decrescente; lista vazia é `[]`. Cada item traz `id`, `sent_at` e `recipient`. Esta entrega não cria linhas de envio.

`GET /v1/files/{id}` entra como rota autenticada nova. Path `id` que não é UUID responde **400** `validation_error` com `Há campos inválidos.` antes da leitura. Com UUID, a leitura só devolve o binário se o arquivo pertencer ao cadastro do `user_id` da sessão (foto do representante ou documento ligado a `registrations` desse usuário). Caso contrário, e quando o `id` não existe em `files`, a resposta é o mesmo **404** `Arquivo não encontrado.`, sem `error.fields`. No **200**, o corpo é o binário lido pela `storage_key` no `FileStore`; `Content-Type` é `mime_type`; `Content-Disposition` é `attachment; filename="<original_filename>"`; `Content-Length` é `size_bytes`. `storage_key` não aparece no corpo nem nos cabeçalhos.

A ordem de status das três rotas é a da spec: sessão **401**; depois **404** de cadastro ou de arquivo; por último **400** de `id` inválido no download.

No cliente, com `confere.login` e `has_registration` `true`, `/home` deixa de mostrar só o marcador. `RegisteredHome` chama `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends` com o Bearer guardado. No **200** do cadastro, a tela mostra empresa, endereço, representante, banco e documentos da última confirmação, o status de envio e o histórico. Sem linhas de envio, o status é “Cadastro ainda não enviado” e o histórico mostra “Nenhum envio realizado.” Com envio, o status reflete `sent` e o instante `last_sent_at`, e o histórico lista os itens recebidos. Download usa o `download_path` publicado e só alcança o próprio usuário pelo contrato do Nest. **401** em qualquer uma dessas leituras abre o login. O **404** de `GET /v1/registrations/me` na Home com booleano `true` não é o caminho feliz desta entrega; a Home vazia continua a da 003 quando `has_registration` é `false`. Sem chave de sessão, `/home` continua no login. Controles de Atualizar, Editar, Excluir e Enviar não entram.

A prova HTTP sobe o Nest em memória, com Supertest, sobre `confere_consulta_prova`, e não executa `main.ts`. A prova de tela sobe esse Nest na porta 3000 e o Next na porta 3001. O navegador usa `http://localhost:3001`.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `back-end/src/registration/registration.service.ts` | `readOwn` devolve `RegistrationView`; lista de envios; leitura de arquivo do dono. |
| `back-end/src/registration/registration.controller.ts` | `GET me` no **200**; `GET me/email-sends`. |
| `back-end/src/registration/registration.repository.ts` | Leitura do agregado persistido; `email_send_status` derivado; lista de `email_sends`; metadados do arquivo do dono. Tipo `RegistrationView` aceita `sent`. |
| `back-end/src/registration/file-store.ts` | Leitura do binário pela `storage_key` já gravada. |
| `back-end/src/registration/registration.module.ts` | Expõe o controller de arquivos se a rota ficar em módulo/arquivo separado. |
| `back-end/src/files/files.controller.ts` (ou equivalente no módulo de cadastro) | `GET v1/files/:id` com guard, validação de UUID e resposta binária. |
| `back-end/src/app.module.ts` | Só se o módulo de arquivos for novo e precisar ser importado. |
| `back-end/src/http/contract-exception.filter.ts` | Só se faltar ramo para o **404** de arquivo; reusa `not_found` e `validation_error` já existentes. |
| `back-end/test/registration.e2e-spec.ts` ou `back-end/test/registration-consulta.e2e-spec.ts` | Prova HTTP dos cenários 4 a 6 e 9 a 13. |
| `front-end/app/home/page.tsx` | Substitui o stub `RegisteredHome` por seções, status, histórico e download. |
| `front-end/app/login-session.ts` | Só se a Home precisar de um helper já existente para Bearer; sem mudar o contrato da chave `confere.login`. |

Permanecem intocados: `specs/004-consulta-cadastro-salvo/spec.md`, `specs/003-primeiro-cadastro/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/` (mapa, interceptor e guard como a 003 fixou), `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/registration/registration.schema.ts`, `back-end/src/registration/registration.multipart.ts`, `back-end/src/registration/registration.writer.ts`, `back-end/src/registration/registration-exists.guard.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/cadastro/`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml`, `.env.example`. Não entram migration, entidade de ORM, `PUT`, `DELETE`, `POST .../email-sends`, wizard novo nem botões de Atualizar / Editar / Excluir / Enviar.

## Decisões técnicas

- A serialização do **200** de `GET /v1/registrations/me` reusa o tipo e a forma do `RegistrationView` do `POST`. A leitura monta o agregado a partir das tabelas persistidas e deriva `email_send_status` de `email_sends`. O `POST` continua sem inserir envio; com zero linhas o **201** permanece `not_sent`.
- Dono do arquivo: o `files.id` está ligado ao `user_id` da sessão via `legal_representatives.photo_file_id` ou `registration_documents.file_id`, ambos sob `registrations` desse usuário. Fora disso, inclusive `id` existente de outra conta, a resposta é **404** `Arquivo não encontrado.`
- `id` de arquivo no path valida como UUID no contrato Nest já usado no projeto (`@Param` com schema). Fora disso, **400** `validation_error` e `Há campos inválidos.` Os cenários não exigem `error.fields` nesse caso.
- Texto de status com envio: a Home mostra que houve envio e inclui o instante `last_sent_at` recebido (ISO-8601 com `Z`). A gramática completa da frase não está na spec; a prova confere a presença desse instante e a ausência de “Cadastro ainda não enviado.”
- Histórico vazio na tela usa exatamente “Nenhum envio realizado.” Status sem envio usa exatamente “Cadastro ainda não enviado.”
- Com `has_registration` `true`, a Home com cadastro chama `GET /v1/registrations/me` e `GET /v1/registrations/me/email-sends`. Isso muda o comportamento da 003, em que o marcador não chamava o GET; o conteúdo da Home com cadastro era fora de escopo lá.
- Download no cliente: link ou pedido autenticado para o `download_path` (`/v1/files/{id}`) com o Bearer da sessão. A prova de tela dos cenários 1 a 3 e 7, 8 e 14 não exige baixar o binário no navegador; a prova do download próprio e alheio é HTTP (cenários 5 e 6).
- Cadastro de exemplo na prova: quando o Dado pede os `files.id` publicados em `docs/documentacao-endpoints.md`, a montagem insere as linhas com esses UUIDs e grava os binários no `FileStore` com as `storage_key` correspondentes. Tamanhos e MIME seguem o exemplo (Cartão CNPJ: `application/pdf`, `cartao-cnpj.pdf`, `184320` bytes).
- Linhas de `email_sends` na prova entram por `INSERT` no Dado do cenário. Esta entrega não tem `POST` de envio.
- O banco da prova é `confere_consulta_prova`, criado vazio no `postgres:18` do compose, com o SQL da spec 001 aplicado uma vez. `DATABASE_URL` da prova aponta para ele. `confere`, `confere_login_prova` e `confere_cadastro_prova` não entram nesta prova.

## Prova

Servidor de dados: `postgres:18` do compose, com `SHOW server_version_num` maior ou igual a `130000`. Cada cenário monta o próprio Dado e não herda linha nem token. Ao começar, a prova apaga as linhas de `email_sends`, `registration_documents`, `legal_representatives`, `bank_accounts`, `company_addresses`, `company_profiles`, `registrations`, `files` e `users`, na ordem que as FKs permitem, esvazia o mapa de tokens e limpa o diretório de binários da prova.

A conta `convidado@exemplo.com`, quando o Dado a cita, entra por `INSERT` em `users` com `password_hash` de `senha-exemplo` gerado por `PasswordHasher` com `logN: 10`. O token dessa conta é o `token` do `POST /v1/auth/login` nesse processo. O hasher da prova HTTP e o do Nest na porta 3000 usam essa substituição.

**Cadastro de exemplo gravado:** uma `registrations` desse `user_id` com `truth_declared_at` preenchido; filhos; quatro `registration_documents`; cinco `files` com os ids e metadados do exemplo quando o cenário os nomeia; binários no `FileStore`. **Sem envio:** zero `email_sends`. **Com envio:** as linhas que o Dado descreve.

A prova HTTP é Vitest e Supertest, com `app.init()` e sem porta. A prova de tela usa o navegador em `http://localhost:3001`, contra o Nest em 3000. Cada cenário de tela começa com o `sessionStorage` no estado que o Dado descreve.

### Cenário 1 — Home com cadastro mostra as seções salvas

Prova de tela. Dado montado: a conta com o cadastro de exemplo, sem envio, e o token nessa chave com `has_registration` `true`. Quando `/home` abre, a rede mostra `GET /v1/registrations/me` com esse Bearer e **200**. A tela é a Home com cadastro e mostra empresa `Padaria Exemplo Ltda` / CNPJ `11222333000181`, endereço na Avenida Paulista, representante `Maria Souza`, banco `Banco do Brasil` e quatro documentos. “Você ainda não tem um cadastro salvo”, a checklist e **Iniciar cadastro** não são a tela aberta.

### Cenário 2 — Status ainda não enviado e histórico vazio explícito

Prova de tela. Dado montado: a Home do cenário 1. A tela mostra “Cadastro ainda não enviado” e “Nenhum envio realizado.” A rede mostra `GET /v1/registrations/me/email-sends` com o Bearer e **200** com `email_sends` igual a `[]`.

### Cenário 3 — Status e histórico com envio registrado

Prova de tela. Dado montado: a conta com o cadastro de exemplo, uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`, e o token com `has_registration` `true`. Quando `/home` abre, `GET /v1/registrations/me` responde **200** com `email_send_status.state` `sent` e `last_sent_at` `2026-11-21T15:30:00Z`; a Home indica esse instante e não mostra “Cadastro ainda não enviado.” `GET /v1/registrations/me/email-sends` responde **200** com um item (`sent_at`, `recipient`, `id` UUID); a Home lista esse envio e não mostra “Nenhum envio realizado.”

### Cenário 4 — Histórico ordenado do mais recente para o mais antigo

Prova HTTP. Dado montado: a conta com o cadastro de exemplo e duas linhas em `email_sends` (`2026-11-20T10:00:00Z` e `2026-11-21T15:30:00Z`). `GET /v1/registrations/me/email-sends` com o Bearer responde **200**; o primeiro item tem `sent_at` `2026-11-21T15:30:00Z` e o segundo `2026-11-20T10:00:00Z`. No mesmo arranjo, `GET /v1/registrations/me` tem `email_send_status.last_sent_at` `2026-11-21T15:30:00Z`.

### Cenário 5 — Download do próprio arquivo

Prova HTTP. Dado montado: a conta com o cadastro de exemplo (Cartão CNPJ com `id` `11111111-2222-4333-8444-555555555552`, `mime_type` `application/pdf`, `original_filename` `cartao-cnpj.pdf`, `size_bytes` `184320`) e o binário correspondente no `FileStore`. `GET /v1/files/11111111-2222-4333-8444-555555555552` com o Bearer responde **200**. `Content-Type` é `application/pdf`. `Content-Disposition` é `attachment; filename="cartao-cnpj.pdf"`. `Content-Length` é `184320`. O corpo são esses bytes. Corpo e cabeçalhos não trazem `storage_key`.

### Cenário 6 — Arquivo de outro usuário não é baixado

Prova HTTP. Dado montado: a conta `convidado@exemplo.com` com o cadastro de exemplo e o token dela; outra conta com arquivo `id` `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` que não pertence a `convidado@exemplo.com`. `GET /v1/files/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee` com o Bearer de `convidado@exemplo.com` responde **404**, `error.code` `not_found`, `error.message` `Arquivo não encontrado.`, sem `error.fields`, e o corpo não é o binário. O mesmo status, código e mensagem ocorrem quando o `id` não existe em `files`.

### Cenário 7 — Sem cadastro, a Home continua vazia

Prova de tela. Dado montado: a conta sem linha em `registrations` e o token com `has_registration` `false`. Quando `/home` abre, a tela é a Home vazia (“Você ainda não tem um cadastro salvo”). A Home com seções, status e histórico não abre. A rede mostra `GET /v1/registrations/me` com **404**, `not_found`, `Cadastro não encontrado.`

### Cenário 8 — Sem sessão, o cadastro salvo não aparece

Prova de tela. Dado montado: a conta com o cadastro de exemplo e nenhum token guardado. A pessoa abre o Confere e tenta chegar à Home com cadastro. A tela aberta é a de login. A Home com cadastro não abre.

### Cenário 9 — GET do cadastro com sucesso

Prova HTTP. Dado montado: a conta com o cadastro de exemplo, sem envio, e o token. `GET /v1/registrations/me` com o Bearer responde **200** com o objeto Cadastro: `id` UUID; instantes em ISO-8601 com `Z`; `email_send_status.state` `not_sent` e `last_sent_at` `null`; seções e `documents` na ordem publicada; `download_path` `/v1/files/{id}`. O corpo serializado não contém senha, `password_hash`, `storage_key` nem id de filhos. Contagens de `registrations` e `email_sends` permanecem as do Dado.

### Cenário 10 — GET do cadastro sem sessão

Prova HTTP. Dado montado: a conta com o cadastro de exemplo. `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido, respondem **401**, `unauthenticated`, `Sessão ausente ou expirada.`, sem `error.fields`. Não há **200**.

### Cenário 11 — GET do histórico sem cadastro

Prova HTTP. Dado montado: a conta sem linha em `registrations` e o token. `GET /v1/registrations/me/email-sends` com o Bearer responde **404**, `not_found`, `Cadastro não encontrado.`, sem `error.fields`. A resposta não é **200** com `[]`.

### Cenário 12 — GET do histórico sem sessão

Prova HTTP. Dado montado: a conta com o cadastro de exemplo. `GET /v1/registrations/me/email-sends` sem `Authorization`, e de novo com `Authorization` inválido, respondem **401**, `unauthenticated`, `Sessão ausente ou expirada.`, sem `error.fields`.

### Cenário 13 — GET do arquivo sem sessão ou com id inválido

Prova HTTP. Dado montado: a conta com o cadastro de exemplo e o arquivo `11111111-2222-4333-8444-555555555552` dela. `GET /v1/files/11111111-2222-4333-8444-555555555552` sem `Authorization`, e de novo com `Authorization` inválido, respondem **401**, `unauthenticated`, `Sessão ausente ou expirada.`, sem `error.fields`; o binário não sai. `GET /v1/files/nao-e-uuid` com o Bearer responde **400**, `validation_error`, `Há campos inválidos.`; o binário não sai.

### Cenário 14 — Sessão perdida na Home com cadastro

Prova de tela. Dado montado: a pessoa na Home com cadastro do cenário 1. A prova remove a chave `confere.login` (ou torna o token ausente do mapa no Nest). Na nova leitura do cadastro, do histórico ou de um arquivo, a tela aberta é a de login. O cadastro salvo deixa de ser exibido.

A definição de pronto fecha quando os quatorze cenários passaram e o diff desta entrega contém o **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `GET /v1/registrations/me/email-sends` e a Home com seções, status, histórico e download. Não contém schema, migration, ORM, `PUT`, `DELETE`, `POST .../email-sends` nem controles de Atualizar / Editar / Excluir / Enviar.

## Ordem

1. Completar a leitura do agregado em `GET /v1/registrations/me` (**200** com `RegistrationView` e `email_send_status` derivado), sem mudar o **404** sem cadastro.
2. Gravar `GET /v1/registrations/me/email-sends` (**200** com lista ordenada ou `[]`; **404** sem cadastro).
3. Gravar `GET /v1/files/{id}` (validação de UUID, dono, binário e o mesmo **404** para ausente ou alheio).
4. Substituir o stub `RegisteredHome` por seções, status, histórico explícito vazio e download via `download_path`.
5. Criar `confere_consulta_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários HTTP 4 a 6 e 9 a 13 no Supertest.
6. Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários de tela 1 a 3, 7, 8 e 14 no navegador.
7. Rodar de novo o e2e já existente de login e o de cadastro da 003 que esta entrega não deve quebrar, e apagar `confere_consulta_prova`.

## Riscos

- **GET 200 ainda só checa existência.** Se `readOwn` continuar em `Promise<void>` após achar a linha, os cenários 1, 3 e 9 falham. A leitura precisa serializar o agregado persistido.
- **Status fixo em `not_sent`.** Reusar o `toRegistrationView` do `POST` sem consultar `email_sends` faz o cenário 3 e o 4 reportarem `not_sent`. A leitura do GET deriva o status; o `POST` sem linhas de envio permanece `not_sent`.
- **404 de arquivo distinto do de cadastro.** Mensagem ou código diferentes entre “outro usuário” e “inexistente” quebram o cenário 6. Os dois casos usam o mesmo **404** `Arquivo não encontrado.`
- **404 de histórico sem cadastro virar lista vazia.** Responder **200** `[]` sem linha em `registrations` confunde com “ainda não enviado” e reprova o cenário 11.
- **Leak de `storage_key`.** Incluir a chave no JSON do Cadastro, no histórico ou nos cabeçalhos do download reprova os cenários 5 e 9.
- **Download sem checagem de dono.** Servir qualquer `files.id` autenticado baixa arquivo de outra conta e reprova o cenário 6.
- **Home com cadastro sem chamar o GET.** Manter o marcador da 003 que não chama `GET /v1/registrations/me` deixa as seções e o status fora da tela e reprova os cenários 1 a 3.
- **404 de `/me` tratado como logout na Home com cadastro.** Na Home vazia da 003, **404** é estado vazio. Nesta entrega, **401** (ou chave ausente) abre o login; misturar os dois expulsaria a pessoa no cenário 7 ou manteria a Home com cadastro no 14.
- **Controles R06–R08.** Botões de Atualizar, Editar, Excluir ou Enviar nesta entrega cumprem item fora de escopo. A Home só mostra seções, status, histórico e download.
- **Migration ou tabela nova.** Qualquer DDL além do da spec 001 está fora de escopo. `email_sends` e `files` já existem.
- **Mapa em outro processo.** Token do Supertest não existe no Nest da porta 3000. Cada prova obtém o Bearer no processo que vai recebê-lo.
- **Binário ausente no FileStore.** Metadados em `files` sem o arquivo no diretório do processo fazem o cenário 5 falhar mesmo com **200** de metadados. O Dado grava o binário junto com a linha.
- **Banco.** A prova só usa `confere_consulta_prova`. Sessão aberta impede o `DROP DATABASE`; as sessões fecham antes. Duas provas ao mesmo tempo no mesmo nome se atropelam. Os e2e de login e de cadastro continuam nos bancos que a 002 e a 003 já usam.
- **Portas.** Nest e Next os dois em 3000 impedem a prova de tela. O Next fica em 3001 e o encaminhamento já existente aponta para o Nest em 3000.
- **Regressão do POST.** Alterar o contrato do **201** ou o **404** sem cadastro ao completar o GET quebra a prova da 003. O **404** e o `POST` permanecem; só o caminho com cadastro no GET passa a serializar.
