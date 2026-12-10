# Tasks 003 — Implementar o primeiro cadastro até salvar

- Spec: specs/003-primeiro-cadastro/spec.md
- Plano: specs/003-primeiro-cadastro/plan.md

A ordem é o mapa da sessão, as duas leituras, o POST, a Home e o wizard, a prova HTTP, a prova de tela e a limpeza. Cada item é uma entrega da seção Ordem do plano. Nenhum item está feito.

## T1

- Id: T1
- Entrega: Acrescentar o mapa do token no **200** do login, o guard local das rotas novas e os ramos novos do filtro de envelope, sem mudar o JSON do login.
- Pronto quando: a Ordem 1. Nenhum cenário da spec 003 fecha só com esta entrega. No **200** de `POST /v1/auth/login`, o processo guarda o par token → `user_id` e devolve o corpo que o handler já produziu. O JSON do login permanece `token` e `has_registration`. A exceção de sessão não é `UnauthorizedException`. O ramo `invalid_credentials` do login permanece. Em `back-end/src/app.module.ts` entra só o registro do interceptor. Os arquivos desta entrega são `back-end/src/session/issued-session.ts`, `back-end/src/session/login-session.interceptor.ts`, `back-end/src/session/session.guard.ts` e os ramos novos de `back-end/src/http/contract-exception.filter.ts`.

O Cenário 1 da spec 002 entra só nesta frase: o mesmo `POST` com `Authorization` inválido também responde **200** com `has_registration` `false`.

Os Cenários 22, 24 e 33 da spec 003 entram só nesta frase de sessão: **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

- Fora deste item: a Ordem 2 (`GET /v1/registrations/me` e `GET /v1/postal-codes/{postal_code}`), a Ordem 3 (`POST /v1/registrations`), a Ordem 4 (Home vazia e wizard), a Ordem 5 (`confere_cadastro_prova` e os cenários 21 a 36), a Ordem 6 (cenários 1 a 20 no navegador) e a Ordem 7 (e2e do login e `DROP DATABASE`). Controllers, schema do cadastro, porto de CEP, wizard e qualquer edição de `back-end/src/auth/`. Guard global (`APP_GUARD`) que leia `Authorization`. Reusar `UnauthorizedException` na sessão. Interceptor que substitua o corpo do login, lance no **200** ou leia `Authorization`. Tabela de sessão. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`.

## T2

- Id: T2
- Entrega: Gravar `GET /v1/registrations/me` no **404** e `GET /v1/postal-codes/{postal_code}` com o porto de leitura.
- Pronto quando: os Cenários 21 a 24 da spec, que este código cumpre. O método não serializa o objeto Cadastro. O porto não tem nome de provedor. Na prova, `01310100` devolve os quatro campos do cenário 6 e `00000000` devolve ausência; isso é a forma de execução, e o critério de passou é o texto abaixo.

Cenário 21 — GET do cadastro quando não há cadastro

> - Dado: a conta sem cadastro e o token dessa conta.
> - Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
> - Então: **404**. `error.code` é `not_found`, `error.message` é `Cadastro não encontrado.`, e `error.fields` está ausente.
> - E: nada fica gravado.

Cenário 22 — GET do cadastro sem sessão

> - Dado: a conta sem cadastro.
> - Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.
> - E: nada fica gravado.

Cenário 23 — GET do CEP com retorno

> - Dado: o token da conta e a consulta de `01310100` com o retorno do cenário 6. A conta está sem cadastro.
> - Quando: `GET /v1/postal-codes/01310100` com `Authorization: Bearer` desse token.
> - Então: **200**. O JSON tem `postal_code` `01310100`, `street` `Avenida Paulista`, `neighborhood` `Bela Vista`, `city` `São Paulo` e `uf` `SP`. O corpo não traz complemento, senha, `password_hash` nem `storage_key`.
> - E: nada fica gravado.
> - E: num arranjo separado, em que essa conta já tem um cadastro gravado, o mesmo `GET` responde **200** com esses campos e essa linha de `registrations` permanece a mesma.

Cenário 24 — GET do CEP sem retorno, path inválido ou sem sessão

> - Dado: o token da conta. A consulta de `00000000` não tem retorno.
> - Quando: `GET /v1/postal-codes/00000000` com `Authorization: Bearer`.
> - Então: **404**, `error.code` `not_found`, `error.message` `CEP não encontrado.`, e `error.fields` ausente. Nada fica gravado.
> - E: `GET /v1/postal-codes/01310-100` e `GET /v1/postal-codes/123`, com o mesmo Bearer, respondem **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `postal_code` com `message` `CEP inválido.`
> - E: `GET /v1/postal-codes/01310100` sem `Authorization` responde **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

- Fora deste item: regravar o mapa, o interceptor ou o JSON do login da Ordem 1, salvo usar o guard local já gravado. A Ordem 3 (`POST /v1/registrations`), a Ordem 4 (Home vazia e wizard), a Ordem 5 (arquivo de prova e execução), a Ordem 6 (navegador) e a Ordem 7 (e2e do login e `DROP DATABASE`). Serializar o Cadastro em `GET /v1/registrations/me`. Levar o **404** desse GET ao login. Nomear provedor de CEP ou chamar a rede no lugar do porto. Pipe ou filtro só em `back-end/src/main.ts`. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T3

- Id: T3
- Entrega: Gravar `POST /v1/registrations`: schema, conflitos, transação, binário fora do banco e **201** com o objeto Cadastro.
- Pronto quando: os Cenários 25 a 36 da spec, que este código cumpre. A ordem de status é a da spec: sessão **401**, `registration_exists` antes do schema, validação **400**, conflito de CNPJ ou CPF, `persist_failed` **500**.

Cenário 25 — POST grava o agregado de exemplo

> - Dado: a conta sem cadastro, o token, e nenhum outro cadastro com esse CNPJ ou esse CPF.
> - Quando: `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e o agregado de exemplo.
> - Então: **201**. O JSON é o objeto Cadastro: `id` UUID não vazio; `created_at` e `updated_at` coincidem, os dois em ISO-8601 com sufixo `Z`; `truth_declared_at` é um instante não vazio no mesmo formato; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
> - E: `company.cnpj` é `11222333000181`, `company.legal_name` é `Padaria Exemplo Ltda`, `company.trade_name` é `Padaria Exemplo`, `company.opening_date` é `2014-05-12`, `company.email` é `contato@padariaexemplo.com.br`, `company.phone` é `11987654321` e `company.website` é `https://padariaexemplo.com.br`.
> - E: `address.postal_code` é `01310100`, `address.street` é `Avenida Paulista`, `address.neighborhood` é `Bela Vista`, `address.city` é `São Paulo`, `address.uf` é `SP` e `address.complement` é `Sala 12`.
> - E: `legal_representative.full_name` é `Maria Souza`, `legal_representative.cpf` é `52998224725`, `legal_representative.rg` é `123456789 SSP/SP`, `legal_representative.birth_date` é `1986-09-03` e `legal_representative.role` é `Sócia-administradora`. `legal_representative.photo` traz `id` UUID, `mime_type` `image/jpeg`, `original_filename` `foto-3x4.jpg`, `size_bytes` igual ao arquivo enviado e `download_path` `/v1/files/{id}` desse `id`.
> - E: `bank_account.bank_name` é `Banco do Brasil`, `bank_account.agency` é `1234-5`, `bank_account.account_number` é `123456-7`, `bank_account.account_type` é `checking`, `bank_account.pix_key_type` é `email` e `bank_account.pix_key` é `contato@padariaexemplo.com.br`.
> - E: `documents` tem quatro itens, nesta ordem, `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`. Cada `file` traz `id` UUID, o `mime_type` e o `original_filename` do agregado de exemplo, `size_bytes` do arquivo enviado e `download_path` `/v1/files/{id}`.
> - E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. O cadastro fica gravado. `users` não ganha linha.

Cenário 26 — POST sem opcionais grava null

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo sem `company.trade_name`, sem `company.website`, sem `address.complement`, sem `bank_account.pix_key_type` e sem `bank_account.pix_key`.
> - Quando: `POST /v1/registrations` com `truth_declared=true` e o restante do agregado de exemplo.
> - Então: **201**. `company.trade_name`, `company.website`, `address.complement`, `bank_account.pix_key_type` e `bank_account.pix_key` são `null`. O cadastro fica gravado, com uma linha em `bank_accounts` e o par PIX nulo.
> - E: num pedido separado, com a conta sem cadastro e essas cinco partes presentes e vazias, a resposta também é **201** e esses cinco valores são `null`.

Cenário 27 — POST normaliza espaços e UF

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `company.legal_name` `  Padaria Exemplo Ltda  ` e `address.uf` `sp`.
> - Quando: `POST /v1/registrations` com `truth_declared=true`.
> - Então: **201**. `company.legal_name` é `Padaria Exemplo Ltda` e `address.uf` é `SP`. O cadastro fica gravado.
> - E: num pedido separado, com a conta sem cadastro e `company.legal_name` só com espaços, a resposta é **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `company.legal_name` com `message` `Campo obrigatório.` Nada fica gravado.

Cenário 28 — POST aceita foto PDF dentro do tamanho

> - Dado: a conta sem cadastro e o token. A parte `legal_representative.photo` é `foto-3x4.pdf`, `application/pdf`, com 10.485.760 bytes. O restante é o agregado de exemplo.
> - Quando: `POST /v1/registrations` com `truth_declared=true`.
> - Então: **201**. `legal_representative.photo.mime_type` é `application/pdf`, `legal_representative.photo.original_filename` é `foto-3x4.pdf` e `legal_representative.photo.size_bytes` é `10485760`. O cadastro fica gravado.

Cenário 29 — POST sem declaração não grava

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `truth_declared` `false`.
> - Quando: `POST /v1/registrations`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `truth_declared` com `message` `A declaração de veracidade é obrigatória.`
> - E: o mesmo status, o mesmo `error.code`, a mesma `error.message` e o mesmo campo ocorrem quando `truth_declared` está ausente e quando o valor é `yes`. Nada fica gravado.

Cenário 30 — POST recusa campo inválido

> - Dado: a conta sem cadastro e o token.
> - Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `company.cnpj` vazio e `company.email` `sem-arroba`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.` `error.fields` inclui `company.cnpj` com `Campo obrigatório.` e `company.email` com `E-mail inválido.` Nada fica gravado.
> - E: com o restante do agregado de exemplo válido, `company.cnpj` `123` responde **400** e `error.fields` inclui `company.cnpj` com `CNPJ inválido.` `legal_representative.cpf` `123` inclui `legal_representative.cpf` com `CPF inválido.` `address.postal_code` `123` inclui `address.postal_code` com `CEP inválido.` `company.opening_date` `12-05-2014` inclui `company.opening_date` com `Data inválida.` `address.uf` `SPP` inclui `address.uf` com `UF inválida.` `bank_account.account_type` `corrente` inclui `bank_account.account_type` com `Valor inválido.`
> - E: em cada um desses pedidos a resposta não é **201** nem **409**, e nada fica gravado.

Cenário 31 — POST recusa arquivo ausente, tipo, vazio ou acima de 10 MB

> - Dado: a conta sem cadastro e o token. O restante do pedido é o agregado de exemplo com `truth_declared=true`.
> - Quando: a parte `legal_representative.photo` não vai no pedido.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `legal_representative.photo` com `message` `Arquivo obrigatório.` Nada fica gravado.
> - E: sem `documents.bank_proof`, `error.fields` inclui `documents.bank_proof` com `Arquivo obrigatório.`
> - E: `documents.cnpj_card` com MIME `text/plain` inclui `documents.cnpj_card` com `O arquivo deve ser PDF, JPG ou PNG.`
> - E: `documents.bank_proof` com 0 bytes inclui `documents.bank_proof` com `Arquivo vazio.`
> - E: `documents.legal_rep_id` com 10.485.761 bytes inclui `documents.legal_rep_id` com `O arquivo excede 10 MB.`
> - E: cada pedido responde **400** e nada fica gravado.

Cenário 32 — POST recusa PIX pela metade e parte desconhecida

> - Dado: a conta sem cadastro e o token.
> - Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `bank_account.pix_key_type` `email` e sem `bank_account.pix_key`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui a mensagem `Informe o tipo e a chave PIX, ou omita os dois.` Nada fica gravado.
> - E: o agregado de exemplo válido mais uma parte `extra` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, sem **201**. Nada fica gravado.

Cenário 33 — POST sem sessão

> - Dado: a conta sem cadastro.
> - Quando: `POST /v1/registrations` com o agregado de exemplo e sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**. Nada fica gravado.
> - E: o mesmo **401** ocorre quando a conta já tem cadastro e o pedido vai sem `Authorization`. A resposta não é **409**. A linha existente permanece a única.

Cenário 34 — Segundo POST do mesmo usuário não cria outra linha

> - Dado: a conta com o cadastro gravado do cenário 25.
> - Quando: `POST /v1/registrations` com `Authorization: Bearer` e o agregado de exemplo.
> - Então: **409**, `error.code` `registration_exists`, `error.message` `Este usuário já possui um cadastro.`, e `error.fields` ausente.
> - E: o mesmo **409**, e não **400**, ocorre quando o corpo é `{}` ou quando `company.cnpj` é `123`. `registrations` continua com uma linha para esse `user_id`. Filhos, `files` e `email_sends` permanecem como estavam. `users` não ganha linha.

Cenário 35 — POST com CNPJ ou CPF de outro cadastro

> - Dado: a conta `convidado@exemplo.com` sem cadastro. Outro usuário já tem cadastro com `company.cnpj` `11222333000181` e CPF diferente de `52998224725`.
> - Quando: `POST /v1/registrations` com o token de `convidado@exemplo.com` e o agregado de exemplo.
> - Então: **409**, `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. Nada fica gravado para `convidado@exemplo.com`. O outro cadastro permanece.
> - E: num arranjo separado, em que o outro cadastro tem o CPF `52998224725` e um CNPJ diferente, a resposta é **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. Nada fica gravado para `convidado@exemplo.com`.
> - E: num arranjo separado, em que o CNPJ e o CPF do agregado já estão no outro cadastro, a resposta é **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`. O pedido devolve um único **409**. Nada fica gravado para `convidado@exemplo.com`.

Cenário 36 — POST que não conclui a gravação

> - Dado: a conta sem cadastro, o token e o agregado de exemplo válido.
> - Quando: `POST /v1/registrations` com `truth_declared=true` e a gravação não conclui.
> - Então: **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`, e `error.fields` ausente.
> - E: nada fica gravado. Não há linha parcial em `registrations`, nos filhos nem em `files`.

- Fora deste item: regravar o mapa ou o JSON do login da Ordem 1, e regravar as leituras da Ordem 2, salvo usar o guard e o filtro já gravados. A Ordem 4 (Home vazia e wizard), a Ordem 5 (arquivo de prova e execução), a Ordem 6 (navegador) e a Ordem 7 (e2e do login e `DROP DATABASE`). Validar o corpo antes de `registration_exists`. Responder **201** no segundo POST. Deixar linha parcial no **500**. Estourar o UNIQUE de CNPJ ou CPF como **500** `persist_failed`. Teto de parser em 10.485.760 bytes. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T4

- Id: T4
- Entrega: Gravar a Home vazia no **404**, o marcador quando `has_registration` é `true`, e o wizard até o `POST`.
- Pronto quando: os Cenários 1 a 20 da spec, que esta tela cumpre. Com `has_registration` `true`, `/home` não chama `GET /v1/registrations/me`. No **201**, a mesma chave `confere.login` guarda o mesmo `token` e `has_registration` `true`.

Cenário 1 — Home vazia lista os 4 documentos

> - Dado: a conta sem cadastro, na Home, com token guardado.
> - Quando: a Home vazia abre.
> - Então: a tela mostra “Você ainda não tem um cadastro salvo” e a checklist **O que você vai precisar** com Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário.
> - E: contrato social, CND, CRF, CNDT e plano de saúde não entram nessa checklist. Visualizar, editar, excluir e enviar não estão disponíveis. Nada fica gravado.

Cenário 2 — Iniciar cadastro abre a empresa

> - Dado: a Home vazia do cenário 1.
> - Quando: a pessoa toca em **Iniciar cadastro**.
> - Então: a tela é Dados da empresa, etapa 1 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.

Cenário 3 — Com cadastro salvo, a Home vazia não abre

> - Dado: a mesma conta com uma linha em `registrations` para esse `user_id` e `truth_declared_at` preenchido.
> - Quando: a pessoa autenticada abre o Confere.
> - Então: a tela aberta é a Home com cadastro. A Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta.
> - E: a linha em `registrations` permanece a única desse `user_id`.

Cenário 4 — Sem sessão, o estado autenticado não abre

> - Dado: nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home vazia ou a qualquer etapa do wizard.
> - Então: a tela aberta é a de login. A Home vazia e o wizard não abrem. Nada fica gravado.

Cenário 5 — Etapa empresa

> - Dado: a pessoa na etapa Dados da empresa, etapa 1 de 6, sem cadastro gravado. As partes de empresa do agregado de exemplo estão preenchidas, com nome fantasia e site vazios.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Endereço da empresa, etapa 2 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.
> - E: se `company.cnpj`, `company.legal_name`, `company.opening_date`, `company.email` ou `company.phone` está vazio, **Continuar** permanece na etapa 1 de 6 e a tela indica `Campo obrigatório.` nesse campo.
> - E: com `company.cnpj` `123`, a tela indica `CNPJ inválido.` Com `company.email` `sem-arroba`, a tela indica `E-mail inválido.` Com `company.opening_date` `12-05-2014`, a tela indica `Data inválida.` Nesses três casos a etapa não muda e o `POST` não sai.

Cenário 6 — CEP com retorno preenche o endereço

> - Dado: a pessoa na etapa Endereço da empresa, etapa 2 de 6. A consulta de `01310100` tem retorno `street = Avenida Paulista`, `neighborhood = Bela Vista`, `city = São Paulo`, `uf = SP`.
> - Quando: ela informa o CEP `01310100`.
> - Então: o cliente chama `GET /v1/postal-codes/01310100` com `Authorization: Bearer` do token. Logradouro, bairro, cidade e UF da etapa passam a ser esses quatro valores. O complemento não é preenchido por essa resposta.
> - E: ela pode alterar logradouro, bairro, cidade e UF antes de continuar. Nada fica gravado.

Cenário 7 — CEP sem retorno deixa o endereço manual

> - Dado: a pessoa na etapa 2 de 6. A consulta de `00000000` não tem retorno.
> - Quando: ela informa o CEP `00000000`.
> - Então: o cliente chama `GET /v1/postal-codes/00000000` e a resposta é **404**. A tela indica `CEP não encontrado.` e permanece na etapa 2 de 6.
> - E: logradouro, bairro, cidade e UF continuam editáveis. Com esses campos, o CEP de 8 dígitos e a UF de 2 letras preenchidos, **Continuar** abre Representante legal, etapa 3 de 6. Nada fica gravado.
> - E: com o CEP `123`, **Continuar** permanece na etapa 2 de 6 e a tela indica `CEP inválido.`

Cenário 8 — Etapa representante

> - Dado: a pessoa na etapa Representante legal, etapa 3 de 6, com as partes do representante do agregado de exemplo, inclusive a foto `image/jpeg` dentro do tamanho.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Dados bancários, etapa 4 de 6. O `POST` não sai. Nada fica gravado. A linha da foto ainda não existe em `files`.
> - E: sem a parte da foto, **Continuar** permanece na etapa 3 de 6 e a tela indica `Arquivo obrigatório.`
> - E: com CPF `123`, a tela indica `CPF inválido.` Com data `03/09/1986`, a tela indica `Data inválida.` Com nome, RG ou cargo vazio, a tela indica `Campo obrigatório.` A etapa não muda.
> - E: foto `image/gif`, foto de 0 bytes ou foto com mais de 10.485.760 bytes não conta como foto anexada. As mensagens são, nesta ordem de casos, `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`
> - E: a mesma etapa com a foto `application/pdf` dentro do tamanho avança para a etapa 4 de 6.

Cenário 9 — Etapa banco

> - Dado: a pessoa na etapa Dados bancários, etapa 4 de 6, com banco, agência, conta com dígito e tipo de conta `checking` (corrente). Tipo e chave PIX estão vazios.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Documentos obrigatórios, etapa 5 de 6. O `POST` não sai. Nada fica gravado.
> - E: o mesmo avanço ocorre com tipo `savings` (poupança).
> - E: com só `bank_account.pix_key_type` ou só `bank_account.pix_key`, a etapa não muda e a tela indica `Informe o tipo e a chave PIX, ou omita os dois.`
> - E: com `bank_account.account_type` `corrente`, a tela indica `Valor inválido.` Com banco, agência, conta ou tipo vazio, a tela indica `Campo obrigatório.`

Cenário 10 — Etapa documentos

> - Dado: a pessoa na etapa Documentos obrigatórios, etapa 5 de 6, com os quatro arquivos do agregado de exemplo.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Revisão e envio, etapa 6 de 6. O `POST` não sai. Nada fica gravado. `files` e `registration_documents` não ganham linha.
> - E: sem um dos quatro slots, a etapa não muda e a tela indica `Arquivo obrigatório.` no slot ausente.
> - E: arquivo que não é PDF, JPG ou PNG, arquivo de 0 bytes ou arquivo acima de 10.485.760 bytes não conta como slot preenchido. As mensagens são `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`

Cenário 11 — Voltar não grava

> - Dado: a pessoa na etapa 2 de 6, com a etapa 1 já válida no cliente e nada gravado.
> - Quando: ela toca em **Voltar**.
> - Então: a tela é Dados da empresa, etapa 1 de 6, com os dados que ela já tinha informado nessa etapa. Nada fica gravado.
> - E: na etapa 1 de 6, **Voltar** abre a Home vazia do cenário 1. O `POST` não sai.

Cenário 12 — Nada persiste antes da confirmação

> - Dado: a conta sem cadastro e a consulta de `01310100` com o retorno do cenário 6.
> - Quando: a pessoa percorre as etapas 1 a 5 com o agregado de exemplo, a etapa de endereço consulta o CEP, os cinco arquivos ficam escolhidos no cliente e a revisão abre, sem confirmar.
> - Então: o cliente não chama `POST /v1/registrations` nem `POST /v1/registrations/me/email-sends`. Nada fica gravado.

Cenário 13 — Revisão mostra as seções e a correção volta à revisão

> - Dado: a pessoa na Revisão e envio, etapa 6 de 6, com o agregado de exemplo no cliente e nada gravado.
> - Quando: a revisão está aberta e, em seguida, ela aciona **Editar** na empresa, altera `company.trade_name` para `Padaria Nova` e conclui a etapa válida.
> - Então: a revisão mostra empresa, endereço, representante, banco e documentos com os dados do cliente. Depois do **Editar**, a tela volta à etapa 6 de 6 e o resumo da empresa mostra `Padaria Nova`.
> - E: o `POST` não sai. Nada fica gravado.

Cenário 14 — Sem declaração, confirmar não salva

> - Dado: a revisão do cenário 13, com a declaração de veracidade desmarcada.
> - Quando: a pessoa confirma o salvamento.
> - Então: o cliente não chama `POST /v1/registrations`. A tela permanece na etapa 6 de 6. Nada fica gravado.

Cenário 15 — Voltar ao painel não grava

> - Dado: a revisão do cenário 13.
> - Quando: a pessoa toca em **Voltar ao painel**.
> - Então: a tela é a Home vazia do cenário 1. O `POST` não sai. Nada fica gravado.

Cenário 16 — Seção incompleta na revisão não conclui

> - Dado: a revisão do cenário 13. Pelo **Editar** da empresa, `company.legal_name` fica vazio.
> - Quando: a pessoa tenta concluir essa etapa e confirma o salvamento.
> - Então: a etapa da empresa indica `Campo obrigatório.` em `company.legal_name`. O `POST` não sai. A Home com cadastro não abre. Nada fica gravado.

Cenário 17 — Confirmar com declaração abre a Home com cadastro

> - Dado: a revisão do cenário 13 e a declaração de veracidade marcada. O agregado no cliente é o de exemplo.
> - Quando: a pessoa confirma o salvamento.
> - Então: o cliente chama `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e `truth_declared=true`. A resposta é **201**. A tela aberta é a Home com cadastro.
> - E: a Home vazia não é a tela aberta. O cliente não chama `POST /v1/registrations/me/email-sends`. O cadastro fica gravado. `email_sends` permanece com zero linhas.

Cenário 18 — Falha ao persistir permanece na revisão

> - Dado: a revisão do cenário 17, com a declaração marcada.
> - Quando: a pessoa confirma e a gravação desse `POST` não conclui.
> - Então: a resposta é **500**, `error.code` é `persist_failed` e `error.message` é `Não foi possível salvar o cadastro.` `error.fields` está ausente.
> - E: a tela permanece na Revisão e envio e mostra `Não foi possível salvar o cadastro.` A Home com cadastro não abre. Nada fica gravado.

Cenário 19 — CNPJ ou CPF de outro cadastro não abre a Home com cadastro

> - Dado: a revisão do cenário 17, em três arranjos separados. No primeiro, outro cadastro já tem `company.cnpj` `11222333000181` e um CPF diferente de `52998224725`. No segundo, outro cadastro já tem `legal_representative.cpf` `52998224725` e um CNPJ diferente de `11222333000181`. No terceiro, outro cadastro já tem esse CNPJ e esse CPF. Em cada arranjo, a conta `convidado@exemplo.com` não tem cadastro.
> - Quando: ela marca a declaração e confirma nesse arranjo.
> - Então: no primeiro, o `POST` responde **409**, `error.code` `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. No segundo, **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. No terceiro, **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`.
> - E: em cada arranjo a Home com cadastro não abre, a tela mostra essa `error.message`, nada fica gravado para `convidado@exemplo.com` e o outro cadastro permanece como estava.

Cenário 20 — Sessão perdida no meio do wizard

> - Dado: a pessoa na etapa 4 de 6, com as etapas anteriores válidas no cliente e nada gravado. O token passa a ser tratado como sessão ausente.
> - Quando: ela segue no wizard.
> - Então: a tela aberta é a de login. Nada fica gravado.

- Fora deste item: regravar o mapa, as leituras e o `POST` das Ordens 1 a 3, salvo chamar as rotas já gravadas. A Ordem 5 (prova HTTP), a Ordem 6 (subir as portas e executar os cenários 1 a 20) e a Ordem 7 (e2e do login e `DROP DATABASE`). Levar o **404** de `GET /v1/registrations/me` ao login. Chamar esse GET quando `has_registration` é `true`. Pintar seções, status de envio, histórico, download, **Atualizar dados**, **Excluir tudo** ou **Enviar por e-mail**. Persistir em **Iniciar cadastro**, **Continuar**, **Voltar**, **Editar**, **Voltar ao painel**, na consulta de CEP ou na confirmação sem `truth_declared` `true`. Rascunho no banco ou outra chave de sessão. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`.

## T5

- Id: T5
- Entrega: Criar `confere_cadastro_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários 21 a 36 no Supertest.
- Pronto quando: a Ordem 5 e a Prova do plano. O serviço `postgres` do compose está no ar, imagem `postgres:18`, e `SHOW server_version_num` é maior ou igual a `130000`. O banco `confere_cadastro_prova` existe, foi criado vazio, e recebeu `db/migrations/001-tabelas-v1.sql` uma vez. `DATABASE_URL` da prova aponta para esse banco. Os bancos `confere` e `confere_login_prova` não entram. Os Cenários 21 a 36 da spec, executados. A prova é Vitest e Supertest em `back-end/test/registration.e2e-spec.ts`, com `app.init()` e sem porta. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo. O escritor que falha vale só na passagem do cenário 36.

Cenário 21 — GET do cadastro quando não há cadastro

> - Dado: a conta sem cadastro e o token dessa conta.
> - Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
> - Então: **404**. `error.code` é `not_found`, `error.message` é `Cadastro não encontrado.`, e `error.fields` está ausente.
> - E: nada fica gravado.

Cenário 22 — GET do cadastro sem sessão

> - Dado: a conta sem cadastro.
> - Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.
> - E: nada fica gravado.

Cenário 23 — GET do CEP com retorno

> - Dado: o token da conta e a consulta de `01310100` com o retorno do cenário 6. A conta está sem cadastro.
> - Quando: `GET /v1/postal-codes/01310100` com `Authorization: Bearer` desse token.
> - Então: **200**. O JSON tem `postal_code` `01310100`, `street` `Avenida Paulista`, `neighborhood` `Bela Vista`, `city` `São Paulo` e `uf` `SP`. O corpo não traz complemento, senha, `password_hash` nem `storage_key`.
> - E: nada fica gravado.
> - E: num arranjo separado, em que essa conta já tem um cadastro gravado, o mesmo `GET` responde **200** com esses campos e essa linha de `registrations` permanece a mesma.

Cenário 24 — GET do CEP sem retorno, path inválido ou sem sessão

> - Dado: o token da conta. A consulta de `00000000` não tem retorno.
> - Quando: `GET /v1/postal-codes/00000000` com `Authorization: Bearer`.
> - Então: **404**, `error.code` `not_found`, `error.message` `CEP não encontrado.`, e `error.fields` ausente. Nada fica gravado.
> - E: `GET /v1/postal-codes/01310-100` e `GET /v1/postal-codes/123`, com o mesmo Bearer, respondem **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `postal_code` com `message` `CEP inválido.`
> - E: `GET /v1/postal-codes/01310100` sem `Authorization` responde **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

Cenário 25 — POST grava o agregado de exemplo

> - Dado: a conta sem cadastro, o token, e nenhum outro cadastro com esse CNPJ ou esse CPF.
> - Quando: `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e o agregado de exemplo.
> - Então: **201**. O JSON é o objeto Cadastro: `id` UUID não vazio; `created_at` e `updated_at` coincidem, os dois em ISO-8601 com sufixo `Z`; `truth_declared_at` é um instante não vazio no mesmo formato; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
> - E: `company.cnpj` é `11222333000181`, `company.legal_name` é `Padaria Exemplo Ltda`, `company.trade_name` é `Padaria Exemplo`, `company.opening_date` é `2014-05-12`, `company.email` é `contato@padariaexemplo.com.br`, `company.phone` é `11987654321` e `company.website` é `https://padariaexemplo.com.br`.
> - E: `address.postal_code` é `01310100`, `address.street` é `Avenida Paulista`, `address.neighborhood` é `Bela Vista`, `address.city` é `São Paulo`, `address.uf` é `SP` e `address.complement` é `Sala 12`.
> - E: `legal_representative.full_name` é `Maria Souza`, `legal_representative.cpf` é `52998224725`, `legal_representative.rg` é `123456789 SSP/SP`, `legal_representative.birth_date` é `1986-09-03` e `legal_representative.role` é `Sócia-administradora`. `legal_representative.photo` traz `id` UUID, `mime_type` `image/jpeg`, `original_filename` `foto-3x4.jpg`, `size_bytes` igual ao arquivo enviado e `download_path` `/v1/files/{id}` desse `id`.
> - E: `bank_account.bank_name` é `Banco do Brasil`, `bank_account.agency` é `1234-5`, `bank_account.account_number` é `123456-7`, `bank_account.account_type` é `checking`, `bank_account.pix_key_type` é `email` e `bank_account.pix_key` é `contato@padariaexemplo.com.br`.
> - E: `documents` tem quatro itens, nesta ordem, `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`. Cada `file` traz `id` UUID, o `mime_type` e o `original_filename` do agregado de exemplo, `size_bytes` do arquivo enviado e `download_path` `/v1/files/{id}`.
> - E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. O cadastro fica gravado. `users` não ganha linha.

Cenário 26 — POST sem opcionais grava null

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo sem `company.trade_name`, sem `company.website`, sem `address.complement`, sem `bank_account.pix_key_type` e sem `bank_account.pix_key`.
> - Quando: `POST /v1/registrations` com `truth_declared=true` e o restante do agregado de exemplo.
> - Então: **201**. `company.trade_name`, `company.website`, `address.complement`, `bank_account.pix_key_type` e `bank_account.pix_key` são `null`. O cadastro fica gravado, com uma linha em `bank_accounts` e o par PIX nulo.
> - E: num pedido separado, com a conta sem cadastro e essas cinco partes presentes e vazias, a resposta também é **201** e esses cinco valores são `null`.

Cenário 27 — POST normaliza espaços e UF

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `company.legal_name` `  Padaria Exemplo Ltda  ` e `address.uf` `sp`.
> - Quando: `POST /v1/registrations` com `truth_declared=true`.
> - Então: **201**. `company.legal_name` é `Padaria Exemplo Ltda` e `address.uf` é `SP`. O cadastro fica gravado.
> - E: num pedido separado, com a conta sem cadastro e `company.legal_name` só com espaços, a resposta é **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `company.legal_name` com `message` `Campo obrigatório.` Nada fica gravado.

Cenário 28 — POST aceita foto PDF dentro do tamanho

> - Dado: a conta sem cadastro e o token. A parte `legal_representative.photo` é `foto-3x4.pdf`, `application/pdf`, com 10.485.760 bytes. O restante é o agregado de exemplo.
> - Quando: `POST /v1/registrations` com `truth_declared=true`.
> - Então: **201**. `legal_representative.photo.mime_type` é `application/pdf`, `legal_representative.photo.original_filename` é `foto-3x4.pdf` e `legal_representative.photo.size_bytes` é `10485760`. O cadastro fica gravado.

Cenário 29 — POST sem declaração não grava

> - Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `truth_declared` `false`.
> - Quando: `POST /v1/registrations`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `truth_declared` com `message` `A declaração de veracidade é obrigatória.`
> - E: o mesmo status, o mesmo `error.code`, a mesma `error.message` e o mesmo campo ocorrem quando `truth_declared` está ausente e quando o valor é `yes`. Nada fica gravado.

Cenário 30 — POST recusa campo inválido

> - Dado: a conta sem cadastro e o token.
> - Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `company.cnpj` vazio e `company.email` `sem-arroba`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.` `error.fields` inclui `company.cnpj` com `Campo obrigatório.` e `company.email` com `E-mail inválido.` Nada fica gravado.
> - E: com o restante do agregado de exemplo válido, `company.cnpj` `123` responde **400** e `error.fields` inclui `company.cnpj` com `CNPJ inválido.` `legal_representative.cpf` `123` inclui `legal_representative.cpf` com `CPF inválido.` `address.postal_code` `123` inclui `address.postal_code` com `CEP inválido.` `company.opening_date` `12-05-2014` inclui `company.opening_date` com `Data inválida.` `address.uf` `SPP` inclui `address.uf` com `UF inválida.` `bank_account.account_type` `corrente` inclui `bank_account.account_type` com `Valor inválido.`
> - E: em cada um desses pedidos a resposta não é **201** nem **409**, e nada fica gravado.

Cenário 31 — POST recusa arquivo ausente, tipo, vazio ou acima de 10 MB

> - Dado: a conta sem cadastro e o token. O restante do pedido é o agregado de exemplo com `truth_declared=true`.
> - Quando: a parte `legal_representative.photo` não vai no pedido.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `legal_representative.photo` com `message` `Arquivo obrigatório.` Nada fica gravado.
> - E: sem `documents.bank_proof`, `error.fields` inclui `documents.bank_proof` com `Arquivo obrigatório.`
> - E: `documents.cnpj_card` com MIME `text/plain` inclui `documents.cnpj_card` com `O arquivo deve ser PDF, JPG ou PNG.`
> - E: `documents.bank_proof` com 0 bytes inclui `documents.bank_proof` com `Arquivo vazio.`
> - E: `documents.legal_rep_id` com 10.485.761 bytes inclui `documents.legal_rep_id` com `O arquivo excede 10 MB.`
> - E: cada pedido responde **400** e nada fica gravado.

Cenário 32 — POST recusa PIX pela metade e parte desconhecida

> - Dado: a conta sem cadastro e o token.
> - Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `bank_account.pix_key_type` `email` e sem `bank_account.pix_key`.
> - Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui a mensagem `Informe o tipo e a chave PIX, ou omita os dois.` Nada fica gravado.
> - E: o agregado de exemplo válido mais uma parte `extra` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, sem **201**. Nada fica gravado.

Cenário 33 — POST sem sessão

> - Dado: a conta sem cadastro.
> - Quando: `POST /v1/registrations` com o agregado de exemplo e sem `Authorization`, e de novo com `Authorization` inválido.
> - Então: nos dois pedidos, **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**. Nada fica gravado.
> - E: o mesmo **401** ocorre quando a conta já tem cadastro e o pedido vai sem `Authorization`. A resposta não é **409**. A linha existente permanece a única.

Cenário 34 — Segundo POST do mesmo usuário não cria outra linha

> - Dado: a conta com o cadastro gravado do cenário 25.
> - Quando: `POST /v1/registrations` com `Authorization: Bearer` e o agregado de exemplo.
> - Então: **409**, `error.code` `registration_exists`, `error.message` `Este usuário já possui um cadastro.`, e `error.fields` ausente.
> - E: o mesmo **409**, e não **400**, ocorre quando o corpo é `{}` ou quando `company.cnpj` é `123`. `registrations` continua com uma linha para esse `user_id`. Filhos, `files` e `email_sends` permanecem como estavam. `users` não ganha linha.

Cenário 35 — POST com CNPJ ou CPF de outro cadastro

> - Dado: a conta `convidado@exemplo.com` sem cadastro. Outro usuário já tem cadastro com `company.cnpj` `11222333000181` e CPF diferente de `52998224725`.
> - Quando: `POST /v1/registrations` com o token de `convidado@exemplo.com` e o agregado de exemplo.
> - Então: **409**, `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. Nada fica gravado para `convidado@exemplo.com`. O outro cadastro permanece.
> - E: num arranjo separado, em que o outro cadastro tem o CPF `52998224725` e um CNPJ diferente, a resposta é **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. Nada fica gravado para `convidado@exemplo.com`.
> - E: num arranjo separado, em que o CNPJ e o CPF do agregado já estão no outro cadastro, a resposta é **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`. O pedido devolve um único **409**. Nada fica gravado para `convidado@exemplo.com`.

Cenário 36 — POST que não conclui a gravação

> - Dado: a conta sem cadastro, o token e o agregado de exemplo válido.
> - Quando: `POST /v1/registrations` com `truth_declared=true` e a gravação não conclui.
> - Então: **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`, e `error.fields` ausente.
> - E: nada fica gravado. Não há linha parcial em `registrations`, nos filhos nem em `files`.

- Fora deste item: reescrever o mapa, as leituras, o `POST` ou a tela para afrouxar o contrato. A Ordem 6 (cenários 1 a 20 no navegador) e a Ordem 7 (`DROP DATABASE` e o e2e do login, salvo o banco desta prova já existir). O escritor que falha fora da passagem do cenário 36. Editar `db/migrations/001-tabelas-v1.sql`. Usar o banco `confere` ou `confere_login_prova`. Subir Nest na porta 3000 ou Next na porta 3001. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema novo, migration nova, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/test/auth-login.e2e-spec.ts`, `back-end/test/app.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T6

- Id: T6
- Entrega: Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários 1 a 20 no navegador, com o escritor que falha só no cenário 18.
- Pronto quando: os Cenários 1 a 20 da spec, executados. A forma de execução é a da seção Prova do plano; o critério de passou é o texto abaixo. O Nest escuta na porta 3000 e o Next na porta 3001. O navegador usa `http://localhost:3001`. O escritor que falha vale só na passagem do cenário 18.

Cenário 1 — Home vazia lista os 4 documentos

> - Dado: a conta sem cadastro, na Home, com token guardado.
> - Quando: a Home vazia abre.
> - Então: a tela mostra “Você ainda não tem um cadastro salvo” e a checklist **O que você vai precisar** com Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário.
> - E: contrato social, CND, CRF, CNDT e plano de saúde não entram nessa checklist. Visualizar, editar, excluir e enviar não estão disponíveis. Nada fica gravado.

Cenário 2 — Iniciar cadastro abre a empresa

> - Dado: a Home vazia do cenário 1.
> - Quando: a pessoa toca em **Iniciar cadastro**.
> - Então: a tela é Dados da empresa, etapa 1 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.

Cenário 3 — Com cadastro salvo, a Home vazia não abre

> - Dado: a mesma conta com uma linha em `registrations` para esse `user_id` e `truth_declared_at` preenchido.
> - Quando: a pessoa autenticada abre o Confere.
> - Então: a tela aberta é a Home com cadastro. A Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta.
> - E: a linha em `registrations` permanece a única desse `user_id`.

Cenário 4 — Sem sessão, o estado autenticado não abre

> - Dado: nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home vazia ou a qualquer etapa do wizard.
> - Então: a tela aberta é a de login. A Home vazia e o wizard não abrem. Nada fica gravado.

Cenário 5 — Etapa empresa

> - Dado: a pessoa na etapa Dados da empresa, etapa 1 de 6, sem cadastro gravado. As partes de empresa do agregado de exemplo estão preenchidas, com nome fantasia e site vazios.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Endereço da empresa, etapa 2 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.
> - E: se `company.cnpj`, `company.legal_name`, `company.opening_date`, `company.email` ou `company.phone` está vazio, **Continuar** permanece na etapa 1 de 6 e a tela indica `Campo obrigatório.` nesse campo.
> - E: com `company.cnpj` `123`, a tela indica `CNPJ inválido.` Com `company.email` `sem-arroba`, a tela indica `E-mail inválido.` Com `company.opening_date` `12-05-2014`, a tela indica `Data inválida.` Nesses três casos a etapa não muda e o `POST` não sai.

Cenário 6 — CEP com retorno preenche o endereço

> - Dado: a pessoa na etapa Endereço da empresa, etapa 2 de 6. A consulta de `01310100` tem retorno `street = Avenida Paulista`, `neighborhood = Bela Vista`, `city = São Paulo`, `uf = SP`.
> - Quando: ela informa o CEP `01310100`.
> - Então: o cliente chama `GET /v1/postal-codes/01310100` com `Authorization: Bearer` do token. Logradouro, bairro, cidade e UF da etapa passam a ser esses quatro valores. O complemento não é preenchido por essa resposta.
> - E: ela pode alterar logradouro, bairro, cidade e UF antes de continuar. Nada fica gravado.

Cenário 7 — CEP sem retorno deixa o endereço manual

> - Dado: a pessoa na etapa 2 de 6. A consulta de `00000000` não tem retorno.
> - Quando: ela informa o CEP `00000000`.
> - Então: o cliente chama `GET /v1/postal-codes/00000000` e a resposta é **404**. A tela indica `CEP não encontrado.` e permanece na etapa 2 de 6.
> - E: logradouro, bairro, cidade e UF continuam editáveis. Com esses campos, o CEP de 8 dígitos e a UF de 2 letras preenchidos, **Continuar** abre Representante legal, etapa 3 de 6. Nada fica gravado.
> - E: com o CEP `123`, **Continuar** permanece na etapa 2 de 6 e a tela indica `CEP inválido.`

Cenário 8 — Etapa representante

> - Dado: a pessoa na etapa Representante legal, etapa 3 de 6, com as partes do representante do agregado de exemplo, inclusive a foto `image/jpeg` dentro do tamanho.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Dados bancários, etapa 4 de 6. O `POST` não sai. Nada fica gravado. A linha da foto ainda não existe em `files`.
> - E: sem a parte da foto, **Continuar** permanece na etapa 3 de 6 e a tela indica `Arquivo obrigatório.`
> - E: com CPF `123`, a tela indica `CPF inválido.` Com data `03/09/1986`, a tela indica `Data inválida.` Com nome, RG ou cargo vazio, a tela indica `Campo obrigatório.` A etapa não muda.
> - E: foto `image/gif`, foto de 0 bytes ou foto com mais de 10.485.760 bytes não conta como foto anexada. As mensagens são, nesta ordem de casos, `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`
> - E: a mesma etapa com a foto `application/pdf` dentro do tamanho avança para a etapa 4 de 6.

Cenário 9 — Etapa banco

> - Dado: a pessoa na etapa Dados bancários, etapa 4 de 6, com banco, agência, conta com dígito e tipo de conta `checking` (corrente). Tipo e chave PIX estão vazios.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Documentos obrigatórios, etapa 5 de 6. O `POST` não sai. Nada fica gravado.
> - E: o mesmo avanço ocorre com tipo `savings` (poupança).
> - E: com só `bank_account.pix_key_type` ou só `bank_account.pix_key`, a etapa não muda e a tela indica `Informe o tipo e a chave PIX, ou omita os dois.`
> - E: com `bank_account.account_type` `corrente`, a tela indica `Valor inválido.` Com banco, agência, conta ou tipo vazio, a tela indica `Campo obrigatório.`

Cenário 10 — Etapa documentos

> - Dado: a pessoa na etapa Documentos obrigatórios, etapa 5 de 6, com os quatro arquivos do agregado de exemplo.
> - Quando: ela toca em **Continuar**.
> - Então: a tela é Revisão e envio, etapa 6 de 6. O `POST` não sai. Nada fica gravado. `files` e `registration_documents` não ganham linha.
> - E: sem um dos quatro slots, a etapa não muda e a tela indica `Arquivo obrigatório.` no slot ausente.
> - E: arquivo que não é PDF, JPG ou PNG, arquivo de 0 bytes ou arquivo acima de 10.485.760 bytes não conta como slot preenchido. As mensagens são `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`

Cenário 11 — Voltar não grava

> - Dado: a pessoa na etapa 2 de 6, com a etapa 1 já válida no cliente e nada gravado.
> - Quando: ela toca em **Voltar**.
> - Então: a tela é Dados da empresa, etapa 1 de 6, com os dados que ela já tinha informado nessa etapa. Nada fica gravado.
> - E: na etapa 1 de 6, **Voltar** abre a Home vazia do cenário 1. O `POST` não sai.

Cenário 12 — Nada persiste antes da confirmação

> - Dado: a conta sem cadastro e a consulta de `01310100` com o retorno do cenário 6.
> - Quando: a pessoa percorre as etapas 1 a 5 com o agregado de exemplo, a etapa de endereço consulta o CEP, os cinco arquivos ficam escolhidos no cliente e a revisão abre, sem confirmar.
> - Então: o cliente não chama `POST /v1/registrations` nem `POST /v1/registrations/me/email-sends`. Nada fica gravado.

Cenário 13 — Revisão mostra as seções e a correção volta à revisão

> - Dado: a pessoa na Revisão e envio, etapa 6 de 6, com o agregado de exemplo no cliente e nada gravado.
> - Quando: a revisão está aberta e, em seguida, ela aciona **Editar** na empresa, altera `company.trade_name` para `Padaria Nova` e conclui a etapa válida.
> - Então: a revisão mostra empresa, endereço, representante, banco e documentos com os dados do cliente. Depois do **Editar**, a tela volta à etapa 6 de 6 e o resumo da empresa mostra `Padaria Nova`.
> - E: o `POST` não sai. Nada fica gravado.

Cenário 14 — Sem declaração, confirmar não salva

> - Dado: a revisão do cenário 13, com a declaração de veracidade desmarcada.
> - Quando: a pessoa confirma o salvamento.
> - Então: o cliente não chama `POST /v1/registrations`. A tela permanece na etapa 6 de 6. Nada fica gravado.

Cenário 15 — Voltar ao painel não grava

> - Dado: a revisão do cenário 13.
> - Quando: a pessoa toca em **Voltar ao painel**.
> - Então: a tela é a Home vazia do cenário 1. O `POST` não sai. Nada fica gravado.

Cenário 16 — Seção incompleta na revisão não conclui

> - Dado: a revisão do cenário 13. Pelo **Editar** da empresa, `company.legal_name` fica vazio.
> - Quando: a pessoa tenta concluir essa etapa e confirma o salvamento.
> - Então: a etapa da empresa indica `Campo obrigatório.` em `company.legal_name`. O `POST` não sai. A Home com cadastro não abre. Nada fica gravado.

Cenário 17 — Confirmar com declaração abre a Home com cadastro

> - Dado: a revisão do cenário 13 e a declaração de veracidade marcada. O agregado no cliente é o de exemplo.
> - Quando: a pessoa confirma o salvamento.
> - Então: o cliente chama `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e `truth_declared=true`. A resposta é **201**. A tela aberta é a Home com cadastro.
> - E: a Home vazia não é a tela aberta. O cliente não chama `POST /v1/registrations/me/email-sends`. O cadastro fica gravado. `email_sends` permanece com zero linhas.

Cenário 18 — Falha ao persistir permanece na revisão

> - Dado: a revisão do cenário 17, com a declaração marcada.
> - Quando: a pessoa confirma e a gravação desse `POST` não conclui.
> - Então: a resposta é **500**, `error.code` é `persist_failed` e `error.message` é `Não foi possível salvar o cadastro.` `error.fields` está ausente.
> - E: a tela permanece na Revisão e envio e mostra `Não foi possível salvar o cadastro.` A Home com cadastro não abre. Nada fica gravado.

Cenário 19 — CNPJ ou CPF de outro cadastro não abre a Home com cadastro

> - Dado: a revisão do cenário 17, em três arranjos separados. No primeiro, outro cadastro já tem `company.cnpj` `11222333000181` e um CPF diferente de `52998224725`. No segundo, outro cadastro já tem `legal_representative.cpf` `52998224725` e um CNPJ diferente de `11222333000181`. No terceiro, outro cadastro já tem esse CNPJ e esse CPF. Em cada arranjo, a conta `convidado@exemplo.com` não tem cadastro.
> - Quando: ela marca a declaração e confirma nesse arranjo.
> - Então: no primeiro, o `POST` responde **409**, `error.code` `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. No segundo, **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. No terceiro, **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`.
> - E: em cada arranjo a Home com cadastro não abre, a tela mostra essa `error.message`, nada fica gravado para `convidado@exemplo.com` e o outro cadastro permanece como estava.

Cenário 20 — Sessão perdida no meio do wizard

> - Dado: a pessoa na etapa 4 de 6, com as etapas anteriores válidas no cliente e nada gravado. O token passa a ser tratado como sessão ausente.
> - Quando: ela segue no wizard.
> - Então: a tela aberta é a de login. Nada fica gravado.

- Fora deste item: os cenários 21 a 36 no Supertest e reescrever a tela, o mapa ou as rotas para afrouxar o contrato. A Ordem 7 (e2e do login e `DROP DATABASE`). O escritor que falha nos cenários 17 e 19, ou deixá-lo ligado fora do cenário 18. Nest e Next os dois na porta 3000. Login, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar a spec, o plano, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/main.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T7

- Id: T7
- Entrega: Rodar de novo o e2e já existente de `POST /v1/auth/login` e apagar `confere_cadastro_prova`.
- Pronto quando: a Ordem 7 e o fecho da Prova do plano. O e2e já existente de `POST /v1/auth/login` em `back-end/test/auth-login.e2e-spec.ts` rodou de novo, sem edição desse arquivo. `confere_cadastro_prova` foi apagado com `DROP DATABASE`, depois de as sessões nesse banco terem fechado.
- Fora deste item: os cenários 1 a 36. Corrigir o `POST /v1/auth/login`, o mapa, as rotas ou a tela. Editar `back-end/test/auth-login.e2e-spec.ts`, a spec, o plano ou `db/migrations/001-tabelas-v1.sql`. Login novo, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos e o conteúdo da Home com cadastro. Alterar `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/main.ts`, `docker-compose.yml` e `.env.example`. Se o e2e falha, o chat para e relata.

## Verificação final

Chat separado. Executa os trinta e seis cenários da spec e não corrige nada nesse turno.

Pronto quando, definição de pronto da spec, copiada:

> Os trinta e seis cenários passaram: a Home vazia e o wizard no Next.js, e `GET /v1/registrations/me` no estado sem cadastro, `GET /v1/postal-codes/{postal_code}` e `POST /v1/registrations` no NestJS, sobre o schema da v1 já aplicado. Nenhum item de fora de escopo foi implementado.

Esse turno não corrige código, spec, plano nem documentos.
