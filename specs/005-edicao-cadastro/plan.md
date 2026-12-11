# Plano 005 — Implementar a edição do cadastro

- Spec: specs/005-edicao-cadastro/spec.md

## Abordagem

A entrega acrescenta `PUT /v1/registrations/me` no NestJS (`back-end`) e os acionamentos **Atualizar dados** / **Editar** por seção na Home do Next.js (`front-end`), em cima do que as specs 003 e 004 já deixaram: sessão em memória, `SessionGuard`, filtro de envelope, multipart, `registrationSchema`/`RegistrationInput` do `POST`, `RegistrationWriter`/`insertRegistration`, `FileStore`, `GET /v1/registrations/me` com `RegistrationView` e `email_send_status` derivado, Home com seções/status/histórico, e o wizard em `/cadastro` com revisão e declaração. Não grava DDL. Persistência usa SQL parametrizado pelo driver `pg`. Não entra ORM.

No Nest, `PUT /v1/registrations/me` entra no mesmo controller de cadastro, atrás do `SessionGuard` e do interceptor multipart. A ordem de status é a da spec: sessão **401**; sem cadastro em `/me` **404** antes do corpo; validação **400**; CNPJ/CPF de outro cadastro **409**; falha ao persistir **500**. O `RegistrationExistsGuard` do `POST` (que responde **409** se já existe) não serve aqui: o `PUT` exige cadastro deste `user_id` e, se não houver, responde o mesmo **404** `Cadastro não encontrado.` já usado no `GET`.

A validação de texto reusa as regras do `POST`. A diferença é só nos cinco arquivos: omitidos são válidos e mantêm o slot; enviados passam pela mesma checagem de MIME/tamanho e substituem. `truth_declared` diferente de `true` responde **400** com `error.fields` em `truth_declared` e `A declaração de veracidade é obrigatória.`, sem substituir o salvo. Opcionais vazios (`trade_name`, `website`, `complement`, par de PIX) gravam `null`.

A substituição é transacional: textos de empresa, endereço, representante e banco atualizam as linhas filhas; `truth_declared_at` e `updated_at` avançam; `created_at` e `registrations.id` permanecem; `email_sends` não é tocado. Para cada arquivo enviado, grava-se o novo binário e a nova linha em `files`, atualiza-se `photo_file_id` / `file_id`, e remove-se o `files` antigo e o binário no `FileStore`. Arquivo omitido não muda metadado nem binário. Em falha depois da validação, o writer falho (já usado no `POST` via `CONFERE_REGISTRATION_WRITER=fail`) ou a transação abortada deixa o agregado, os arquivos e o histórico como antes; a resposta é **500** `persist_failed`. O **200** serializa o mesmo `RegistrationView` do `GET`/`POST`, com `email_send_status` derivado das linhas que permaneceram.

No cliente, a Home com cadastro ganha **Atualizar dados** e **Editar** em cada seção. Os dois caminhos abrem o wizard já existente em `/cadastro`, pré-preenchido com o agregado do `GET /v1/registrations/me` (textos e metadados dos arquivos já salvos; slots omitidos no `PUT` enquanto a pessoa não escolher arquivo novo). **Atualizar dados** abre o preenchimento na etapa empresa e percorre até a revisão. **Editar** seção abre a etapa correspondente; ao continuar com a etapa válida, o fluxo segue para a revisão com o restante do agregado já conhecido (o mesmo padrão de “corrigir seção” já usado na revisão do primeiro cadastro). Sair sem confirmar (**Voltar ao painel** ou abandono) não monta nem envia `PUT`. Declaração desmarcada não chama a API. Com declaração marcada, `confirmRegistration` monta `multipart/form-data` com o agregado reunido e chama `PUT /v1/registrations/me` (não o `POST`). No **200**, atualiza `has_registration` se necessário e abre a Home com o cadastro refletido. Sem token, a Home continua no login e a edição não aplica.

A prova HTTP sobe o Nest em memória, com Supertest, sobre `confere_edicao_prova`, e não executa `main.ts`. A prova de tela sobe esse Nest na porta 3000 e o Next na porta 3001. O navegador usa `http://localhost:3001`.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `back-end/src/registration/registration.schema.ts` | Modo ou schema de atualização: textos iguais ao `POST`; cinco arquivos opcionais; `truth_declared` obrigatório `true`. |
| `back-end/src/registration/registration.schema.spec.ts` | Prova unitária do schema de edição (arquivo omitido válido; declaração inválida). |
| `back-end/src/registration/registration.controller.ts` | `PUT me` com guard de sessão, checagem de cadastro existente, multipart e schema de atualização. |
| `back-end/src/registration/registration.service.ts` | `updateOwn`: conflito CNPJ/CPF de outro cadastro; orquestra store + writer de substituição; **404** sem cadastro; **500** no writer falho. |
| `back-end/src/registration/registration.repository.ts` | Update do agregado; preservar `created_at` e `email_sends`; trocar `file_id`/`photo_file_id`; ler view após update. |
| `back-end/src/registration/registration.writer.ts` | Writer de substituição (ou método no writer atual) usado pelo `PUT`; reusa `FailingRegistrationWriter` / env `CONFERE_REGISTRATION_WRITER` para o cenário **500**. |
| `back-end/src/registration/file-store.ts` | Grava binário novo e remove o antigo na troca de slot; sem mudar o contrato de leitura da 004. |
| `back-end/src/registration/registration.module.ts` | Só se o guard/schema/writer novos precisarem de provider. |
| `back-end/src/registration/registration-requires.guard.ts` (ou equivalente no service) | Exige cadastro deste usuário no `PUT`; **404** `Cadastro não encontrado.` antes do corpo. |
| `back-end/src/http/contract-exception.filter.ts` | Só se faltar ramo já existente para os códigos desta rota; reusa `unauthenticated`, `not_found`, `validation_error`, conflitos e `persist_failed`. |
| `back-end/test/registration-edicao.e2e-spec.ts` (ou extensão dedicada) | Prova HTTP dos cenários 4 a 11. |
| `front-end/app/home/page.tsx` | Aciona **Atualizar dados** e **Editar** por seção a partir da Home com cadastro. |
| `front-end/app/cadastro/page.tsx` | Modo edição/atualização: pré-preenche draft; confirma com `PUT`; **Voltar ao painel** sem `PUT`. |
| `front-end/app/cadastro/steps.tsx` | Só o necessário para slots de arquivo já salvos (omitir no `PUT` até novo upload). |
| `front-end/app/registration-draft.ts` | Monta `FormData` do `PUT` com arquivos opcionais; converte `RegistrationView` → draft. |
| `front-end/app/login-session.ts` | Só se precisar helper já existente para Bearer / `has_registration`; sem mudar a chave `confere.login`. |

Permanecem intocados: `specs/005-edicao-cadastro/spec.md`, `specs/004-consulta-cadastro-salvo/`, `specs/003-primeiro-cadastro/` (contrato do `POST` e do **404** sem cadastro), `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/` (mapa, interceptor e guard como a 003 fixou), `back-end/src/postal-code/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/registration/registration.multipart.ts` (salvo reuso sem mudar o contrato do `POST`), `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml`, `.env.example`. Não entram migration, entidade de ORM, `DELETE /v1/registrations/me`, `POST .../email-sends`, controles de **Excluir tudo** ou **Enviar por e-mail**, nem redesign do primeiro `POST`.

## Decisões técnicas

- Schema de atualização: o `PUT` usa o mesmo parser multipart e as mesmas regras de texto do `POST`, com um modo em que os cinco arquivos são opcionais. O `POST` continua exigindo os cinco. A mensagem de `truth_declared` inválido é a já publicada no schema do `POST`.
- Existência de cadastro no `PUT`: checagem dedicada (guard ou início do service) responde **404** `not_found` / `Cadastro não encontrado.` antes de validar o corpo. Não reutiliza o `RegistrationExistsGuard` do `POST`.
- CNPJ/CPF deste cadastro: o conflito ignora o próprio `registration_id`; só outro cadastro gera **409** (`cnpj_conflict`, `cpf_conflict` ou `identifier_conflict`) com as mensagens já do contrato.
- Troca de arquivo: novo binário no `FileStore` + nova linha `files` + update da FK + delete do `files` antigo e do binário antigo, na mesma transação de dados. Se a persistência falhar, nada disso fica visível no `GET`.
- Writer: a substituição passa por `RegistrationWriter` (método de update ou implementação irmã) para o cenário 11 reutilizar `CONFERE_REGISTRATION_WRITER=fail` sem mock ad hoc.
- Primeira tela de **Atualizar dados**: abre a etapa empresa (1/6) e percorre até a revisão. A spec não fixou a primeira tela além de chegar à revisão e ao `PUT`; a prova de tela confere o caminho até a revisão com declaração, não um atalho direto só à revisão.
- Transporte Home → `/cadastro`: a Home grava um sinal de edição no `sessionStorage` (modo `update` ou `edit` + seção + snapshot do agregado já carregado, ou só o modo/seção e o wizard refaz o `GET`). A chave de login `confere.login` não muda. O draft de edição não é persistido no servidor.
- Confirmação no wizard com cadastro já salvo: `confirmRegistration` chama `PUT /v1/registrations/me`. O caminho sem cadastro (`has_registration` falso) continua no `POST` da 003.
- Arquivos no cliente: slot sem arquivo novo não entra no `FormData`; slot com arquivo novo entra como no `POST`. Metadados exibidos na etapa vêm do `GET` até haver substituto.
- Banco da prova: `confere_edicao_prova`, criado vazio no `postgres:18` do compose, com o SQL da spec 001 aplicado uma vez. `DATABASE_URL` da prova aponta para ele. `confere`, `confere_login_prova`, `confere_cadastro_prova` e `confere_consulta_prova` não entram nesta prova.

## Prova

Servidor de dados: `postgres:18` do compose, com `SHOW server_version_num` maior ou igual a `130000`. Cada cenário monta o próprio Dado e não herda linha nem token. Ao começar, a prova apaga as linhas de `email_sends`, `registration_documents`, `legal_representatives`, `bank_accounts`, `company_addresses`, `company_profiles`, `registrations`, `files` e `users`, na ordem que as FKs permitem, esvazia o mapa de tokens e limpa o diretório de binários da prova.

A conta `convidado@exemplo.com`, quando o Dado a cita, entra por `INSERT` em `users` com `password_hash` de `senha-exemplo` gerado por `PasswordHasher` com `logN: 10`. O token dessa conta é o `token` do `POST /v1/auth/login` nesse processo.

**Cadastro de exemplo gravado:** uma `registrations` desse `user_id` com `truth_declared_at` preenchido; filhos; quatro `registration_documents`; cinco `files` com os ids e metadados do exemplo quando o cenário os nomeia; binários no `FileStore`. **Com envio:** uma linha em `email_sends` com `sent_at` `2026-11-21T15:30:00Z` e `recipient` `equipe@zello.example`, salvo quando o Dado diz o contrário.

A prova HTTP é Vitest e Supertest, com `app.init()` e sem porta. A prova de tela usa o navegador em `http://localhost:3001`, contra o Nest em 3000. Cada cenário de tela começa com o `sessionStorage` no estado que o Dado descreve.

### Cenário 1 — Atualização completa substitui o salvo após nova declaração

Prova de tela. Dado montado: a conta com o cadastro de exemplo, com envio, token com `has_registration` `true`, Home com cadastro. Quando a pessoa toca em **Atualizar dados**, altera `company.legal_name` para `Padaria Exemplo Atualizada Ltda`, chega à revisão, marca a declaração e confirma, a rede mostra `PUT /v1/registrations/me` com Bearer, multipart e `truth_declared=true`, resposta **200**. O JSON tem a razão atualizada; `updated_at` e `truth_declared_at` deste `PUT` (ISO-8601 com `Z`); `created_at` da primeira gravação. A tela aberta é a Home com a razão atualizada.

### Cenário 2 — Edição por seção substitui o salvo após nova declaração

Prova de tela. Dado montado: Home do cenário 1. A pessoa toca em **Editar** na seção empresa, altera `company.phone` para `11999998888`, segue à revisão com o restante do agregado, marca a declaração e confirma. A rede mostra `PUT` com o agregado e `truth_declared=true`, **200** com `company.phone` `11999998888` e demais seções do exemplo. A tela aberta é a Home com cadastro.

### Cenário 3 — Sair sem confirmar não chama a API

Prova de tela. Dado montado: Home com cadastro; a pessoa abriu **Atualizar dados** ou **Editar** e alterou dados no cliente. Quando sai sem confirmar (ex.: **Voltar ao painel**), a rede não mostra `PUT /v1/registrations/me`. `GET /v1/registrations/me` continua **200** com o cadastro de exemplo. A tela aberta é a Home com o anterior.

### Cenário 4 — Declaração ausente não persiste a edição

Prova mista. Na tela: revisão de edição com campos válidos e declaração desmarcada; confirmar não envia `PUT`. Em HTTP: `PUT` com `truth_declared` ausente, `false` ou outro valor e restante válido responde **400**, `validation_error`, `Há campos inválidos.`, `error.fields` com `truth_declared` / `A declaração de veracidade é obrigatória.`; `GET` posterior mantém o exemplo; `updated_at` e `truth_declared_at` não avançam para este pedido.

### Cenário 5 — Arquivo omitido permanece; arquivo enviado substitui

Prova HTTP. Dado montado: cadastro de exemplo com Cartão CNPJ `11111111-2222-4333-8444-555555555552` / `cartao-cnpj.pdf`. `PUT` com textos válidos, `truth_declared=true`, só `documents.cnpj_card` novo (`cartao-cnpj-atualizado.pdf`, PDF válido 1–10.485.760 bytes), demais arquivos omitidos. Resposta **200**: `cnpj_card` com novo `file.id`, `original_filename` `cartao-cnpj-atualizado.pdf`, `download_path` `/v1/files/{novo_id}`; foto e os outros três documentos mantêm os ids do exemplo. `GET /v1/files/11111111-2222-4333-8444-555555555552` com o mesmo token responde **404**, `not_found`, `Arquivo não encontrado.`

### Cenário 6 — Histórico de envios permanece após edição

Prova HTTP. Dado montado: cadastro de exemplo com a linha de envio do Dado comum. `PUT` válido com textos do exemplo, arquivos omitidos, `truth_declared=true` responde **200** com `email_send_status.state` `sent` e `last_sent_at` `2026-11-21T15:30:00Z`. `GET /v1/registrations/me/email-sends` responde **200** com o mesmo envio; nenhuma linha removida.

### Cenário 7 — PUT sem sessão

Prova HTTP. Dado montado: cadastro de exemplo. `PUT` sem `Authorization` e com `Authorization` inválido, corpo válido e `truth_declared=true`, respondem **401**, `unauthenticated`, `Sessão ausente ou expirada.`, sem `error.fields`. Não há **200**. O cadastro permanece inalterado.

### Cenário 8 — PUT sem cadastro

Prova HTTP. Dado montado: conta sem linha em `registrations` e o token. `PUT` com Bearer, corpo válido e `truth_declared=true` responde **404**, `not_found`, `Cadastro não encontrado.`, sem `error.fields`. Não nasce cadastro por este `PUT`.

### Cenário 9 — PUT inválido não substitui o salvo

Prova HTTP. Dado montado: cadastro de exemplo com `company.legal_name` `Padaria Exemplo Ltda`. `PUT` com `truth_declared=true`, `company.legal_name` vazio ou omitido, restante válido, arquivos omitidos, responde **400**, `validation_error`, `Há campos inválidos.`, `error.fields` com `company.legal_name` / `Campo obrigatório.` `GET /v1/registrations/me` continua **200** com a razão original; `updated_at` e `truth_declared_at` não avançam para este pedido.

### Cenário 10 — CNPJ ou CPF deste cadastro são válidos; de outro cadastro conflita

Prova HTTP. Dado montado: conta de exemplo (CNPJ `11222333000181`, CPF `52998224725`) e outra conta com CNPJ `33444555000199`. `PUT` reenviando o próprio CNPJ/CPF, arquivos omitidos, `truth_declared=true` responde **200** sem **409**. No mesmo arranjo, `PUT` com `company.cnpj` `33444555000199` responde **409**, `cnpj_conflict`, `Este CNPJ já está vinculado a outro cadastro.`, `error.fields` em `company.cnpj`; o cadastro de `convidado@exemplo.com` permanece com `11222333000181`.

### Cenário 11 — Falha ao persistir não substitui o salvo

Prova HTTP. Dado montado: cadastro de exemplo e token; processo Nest com `CONFERE_REGISTRATION_WRITER=fail` (ou equivalente que falha depois da validação). `PUT` válido com `truth_declared=true` responde **500**, `persist_failed`, `Não foi possível salvar o cadastro.` `GET` posterior mantém cadastro, arquivos e histórico de antes; sem estado parcial.

### Cenário 12 — Sem sessão na Home, a edição não aplica

Prova de tela. Dado montado: cadastro de exemplo e nenhum token guardado. A pessoa abre o Confere e tenta chegar à Home para **Atualizar dados** ou **Editar**. A tela aberta é a de login. Nenhum `PUT` é enviado.

A definição de pronto fecha quando os doze cenários passaram e o diff desta entrega contém `PUT /v1/registrations/me` e os acionamentos de edição/atualização na Home até a revisão. Não contém schema, migration, ORM, `DELETE`, `POST .../email-sends` nem controles de Excluir / Enviar.

## Ordem

1. Gravar o schema/modo de atualização (textos do `POST`, arquivos opcionais, `truth_declared=true`) sem mudar a obrigatoriedade dos arquivos no `POST`.
2. Gravar a substituição persistida do agregado (`updateOwn` / writer / repository / `FileStore`: textos, timestamps, troca de arquivo, preservação de `email_sends` e `created_at`).
3. Expor `PUT /v1/registrations/me` no controller com a ordem de status **401** → **404** → **400** → **409** → **500** / **200**.
4. Acrescentar **Atualizar dados** e **Editar** por seção na Home, pré-preencher `/cadastro` e confirmar com `PUT` (sair sem confirmar e declaração ausente não chamam a API).
5. Criar `confere_edicao_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários HTTP 4 (parte API), 5 a 11 no Supertest.
6. Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários de tela 1 a 4 (parte UI) e 12 no navegador.
7. Rodar de novo o e2e já existente de login, o de cadastro da 003 e o de consulta da 004 que esta entrega não deve quebrar, e apagar `confere_edicao_prova`.

## Riscos

- **Arquivos obrigatórios no schema do PUT.** Reusar o schema do `POST` sem tornar os cinco arquivos opcionais faz o cenário 5 e o 6 falharem com **400** indevido.
- **POST afrouxado.** Tornar arquivos opcionais também no `POST` quebra a prova da 003. O modo de atualização é só do `PUT`.
- **404 depois do corpo.** Validar multipart antes de checar cadastro inverte a ordem da spec e pode mascarar o cenário 8.
- **RegistrationExistsGuard no PUT.** Responder **409** `registration_exists` quando já há cadastro inverte o contrato do `PUT` (que exige cadastro).
- **Apagar `email_sends` no update.** Qualquer `DELETE` ou replace do histórico reprova o cenário 6.
- **Arquivo antigo baixável após troca.** Não remover `files`/binário antigo reprova o cenário 5.
- **PUT chamado no abandonar.** **Voltar ao painel** ou sair da revisão sem declaração ainda disparando `PUT` reprova os cenários 3 e 4.
- **Continuar no POST na edição.** Confirmar edição com `POST /v1/registrations` gera **409** `registration_exists` e não cumpre R06.
- **Draft sem agregado completo na edição por seção.** Enviar só a seção alterada sem o restante conhecido falha validação ou apaga dados; o cliente reúne o agregado inteiro.
- **CNPJ/CPF próprio como conflito.** Incluir o próprio cadastro na checagem de unicidade reprova a primeira metade do cenário 10.
- **500 com estado parcial.** Commit parcial de textos ou arquivos sem rollback reprova o cenário 11.
- **Controles R07/R08.** **Excluir tudo** ou **Enviar por e-mail** nesta entrega cumprem item fora de escopo.
- **Migration ou tabela nova.** Qualquer DDL além do da spec 001 está fora de escopo.
- **Mapa em outro processo.** Token do Supertest não existe no Nest da porta 3000. Cada prova obtém o Bearer no processo que vai recebê-lo.
- **Banco.** A prova só usa `confere_edicao_prova`. Sessão aberta impede o `DROP DATABASE`. Duas provas ao mesmo tempo no mesmo nome se atropelam. Os e2e de login, cadastro e consulta continuam nos bancos que já usam.
- **Portas.** Nest e Next os dois em 3000 impedem a prova de tela. O Next fica em 3001 e o encaminhamento já existente aponta para o Nest em 3000.
- **Regressão do GET/POST.** Alterar o contrato do **201**, do **200** de consulta ou do **404** sem cadastro ao acrescentar o `PUT` quebra as provas da 003 e da 004.
