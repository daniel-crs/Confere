# Plano 003 — Implementar o primeiro cadastro até salvar

- Spec: specs/003-primeiro-cadastro/spec.md

## Abordagem

A entrega nasce no NestJS (`back-end`) e no Next.js (`front-end`), em cima do login, da chave `confere.login`, do filtro de envelope e do schema da spec 001 já aplicado em `db/migrations/001-tabelas-v1.sql`. Esta entrega não grava DDL. A leitura e a escrita usam SQL parametrizado pelo driver `pg`. Não entra ORM.

O login permanece o que o plano 002 fixou: `POST /v1/auth/login` responde **200** com `token` opaco (`crypto.randomBytes`) e `has_registration`, não lê `Authorization` e não ganha campo no JSON. No mesmo processo, quando esse **200** sai, o e-mail do corpo já aceito resolve `users.id` e o processo guarda o par token → `user_id` em memória. As rotas novas leem esse mapa. Token ausente do mapa, cabeçalho ausente ou `Authorization` inválido respondem **401** `unauthenticated`, com `error.message` `Sessão ausente ou expirada.` e sem `error.fields`. O guard dessas rotas é local a elas. Não há guard global: o `POST` de login com Bearer inválido continua **200**.

`GET /v1/registrations/me` entra só no estado sem linha em `registrations`. Com sessão e sem essa linha, responde **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, sem `error.fields`. Esse **404** é a Home vazia. O método não serializa o objeto Cadastro. O **200** desse GET fica fora desta entrega, e a prova não o chama.

`GET /v1/postal-codes/{postal_code}` consulta um porto de leitura. O plano não nomeia provedor. Path com exatamente 8 dígitos e com retorno responde **200** com `postal_code`, `street`, `neighborhood`, `city` e `uf`. Sem retorno, inclusive falha da leitura, responde **404**, `error.message` `CEP não encontrado.`, sem `error.fields`. Path fora de 8 dígitos responde **400** `validation_error`, com `error.fields` em `postal_code` e a mensagem `CEP inválido.` A consulta não grava cadastro.

`POST /v1/registrations` recebe `multipart/form-data`. A ordem de status é a da spec: sessão **401**; cadastro deste usuário **409** `registration_exists` antes de validar o corpo; validação **400**; CNPJ ou CPF de outro cadastro **409**; falha ao persistir **500**. O sucesso responde **201** com o objeto Cadastro. `download_path` é `/v1/files/{id}`. Cada Arquivo traz também `created_at` em ISO-8601 com sufixo `Z`, como o objeto Arquivo de `docs/documentacao-endpoints.md`. O corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`.

A gravação abre uma transação no `pg` e insere uma linha em `registrations`, uma em cada filho, quatro em `registration_documents` e cinco em `files`. Nenhuma em `email_sends` e nenhuma nova em `users`. `email_send_status` sai derivado: sem linha de envio, `state` `not_sent` e `last_sent_at` `null`. Os cinco binários vão para um diretório do processo; `files.storage_key` guarda a chave e não sai no JSON. Se a transação não conclui, ela desfaz as linhas e o processo apaga os binários daquela tentativa. A resposta é **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`, sem `error.fields`.

No cliente, `/` continua o login. `/home`, com `confere.login` ausente, continua mostrando o login. Com `has_registration` `true`, `/home` mostra o marcador **Home com cadastro** e não chama `GET /v1/registrations/me`. Com `has_registration` `false`, `/home` chama esse GET com o Bearer guardado; o **404** abre a Home vazia: “Você ainda não tem um cadastro salvo”, a checklist **O que você vai precisar** com Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário, e **Iniciar cadastro**. Visualizar, editar, excluir e enviar não aparecem. O **401** nesse GET devolve a pessoa ao login.

**Iniciar cadastro** abre o wizard no cliente, em `/cadastro`, na ordem empresa, endereço, representante, banco, documentos e revisão, com “N de 6”. Os campos e os cinco arquivos ficam na memória da página. **Continuar** só avança com os obrigatórios da etapa válidos, pelas frases da spec. **Voltar** volta à etapa anterior; na empresa, volta à Home vazia. Na revisão, **Editar** reabre a seção com a mesma validação e, ao concluir a etapa válida, devolve à revisão. **Voltar ao painel** volta à Home vazia. Confirmar sem a declaração marcada não chama o `POST`. Com a declaração marcada, o cliente envia o agregado em `multipart/form-data` e `truth_declared` na string `true`. No **201**, a mesma chave `confere.login` guarda o mesmo `token` e `has_registration` `true`, e a tela aberta é o marcador **Home com cadastro**. No **500** e nos **409** de CNPJ ou CPF, a pessoa permanece na revisão e vê a `error.message`.

Cada ação do wizard lê a chave antes de seguir. Sem a chave, a tela aberta é o login e nenhum `POST /v1/registrations` sai. O CEP só é consultado com 8 dígitos.

A prova HTTP sobe o Nest em memória, com Supertest, sobre `confere_cadastro_prova`, e não executa `main.ts`. O filtro e o pipe registrados no módulo são os que a prova enxerga. A prova de tela sobe esse Nest na porta 3000, com o mesmo hasher, o mesmo mapa de CEP e o mesmo processo de sessão, e o Next na porta 3001. O navegador usa `http://localhost:3001`.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `back-end/src/app.module.ts` | Importa os módulos de cadastro e de CEP e registra o interceptor que memoriza o token do login. |
| `back-end/src/http/contract-exception.filter.ts` | Acrescenta `unauthenticated`, `not_found`, os **409** desta spec e `persist_failed`. O ramo de `invalid_credentials` e o de `validation_error` do login permanecem. |
| `back-end/src/session/issued-session.ts` | Mapa em memória token → `user_id`. |
| `back-end/src/session/login-session.interceptor.ts` | No **200** de `POST /v1/auth/login`, grava o par. Devolve o corpo do login como está. |
| `back-end/src/session/session.guard.ts` | Guard das rotas novas. Sessão ausente ou token fora do mapa: **401** `unauthenticated`, antes do corpo. |
| `back-end/src/postal-code/postal-code.module.ts` | Módulo do CEP. Recebe o porto de leitura. |
| `back-end/src/postal-code/postal-code-lookup.ts` | Porto: 8 dígitos com retorno, ou ausência de retorno. Sem nome de provedor. |
| `back-end/src/postal-code/postal-code.controller.ts` | `GET v1/postal-codes/:postal_code`. |
| `back-end/src/postal-code/postal-code.service.ts` | **200**, **400** ou **404** do contrato. Não grava. |
| `back-end/src/registration/registration.module.ts` | Módulo do cadastro, do guard e do diretório dos binários. |
| `back-end/src/registration/registration.controller.ts` | `GET v1/registrations/me` no **404** e `POST v1/registrations` no **201**. |
| `back-end/src/registration/registration.schema.ts` | Partes aceitas, normalização e frases da spec. Parte fora da lista entra no **400**. |
| `back-end/src/registration/registration.service.ts` | Ordem de status, conflitos de CNPJ e CPF, transação e objeto Cadastro. |
| `back-end/src/registration/registration.repository.ts` | SQL parametrizado das tabelas que o POST grava e da leitura de ausência. |
| `back-end/src/registration/file-store.ts` | Binário no diretório do processo. A chave fica em `files.storage_key`. |
| `back-end/test/registration.e2e-spec.ts` | Prova HTTP dos cenários 21 a 36. |
| `front-end/app/login-session.ts` | Lê o token já guardado e, no **201**, grava `has_registration` `true` na mesma chave. |
| `front-end/app/home/page.tsx` | Home vazia a partir do **404**, ou o marcador **Home com cadastro** quando o booleano guardado é `true`. |
| `front-end/app/cadastro/page.tsx` | Wizard, revisão, declaração e `POST`. |

Permanecem intocados: `specs/003-primeiro-cadastro/spec.md`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/auth.controller.ts`, `back-end/src/auth/auth.service.ts`, `back-end/src/auth/auth.module.ts`, `back-end/src/auth/auth.repository.ts`, `back-end/src/auth/login.schema.ts`, `back-end/src/main.ts`, `back-end/src/app.controller.ts`, `back-end/src/app.service.ts`, `back-end/src/app.controller.spec.ts`, `back-end/test/app.e2e-spec.ts`, `back-end/test/auth-login.e2e-spec.ts`, `front-end/app/page.tsx`, `front-end/app/login-form.tsx`, `front-end/app/layout.tsx`, `front-end/next.config.ts`, `docker-compose.yml`, `.env.example`. Não entram migration, entidade de ORM, `PUT`, `DELETE`, `GET /v1/files/{id}` nem rota de envio de e-mail.

## Decisões técnicas

- O token que as rotas novas aceitam é o que o login já emite. O mapa vive no processo que emitiu o token, sem tabela e sem prazo. A prova que precisa de Bearer faz o `POST /v1/auth/login` nesse mesmo processo. Token fora do mapa é sessão ausente. Os cenários não usam duração.
- O guard não é global e não entra em `POST /v1/auth/login`. A exceção de sessão é outra classe, distinta de `UnauthorizedException`, porque o filtro já traduz essa classe para `invalid_credentials`.
- `company.email` usa a aceitação já usada no e-mail do login: um `@`, parte local não vazia, domínio com um ponto que não fica na ponta. A prova envia `contato@padariaexemplo.com.br` e `sem-arroba`. Não publica outra gramática.
- O porto de CEP, na prova HTTP e no Nest da porta 3000, devolve para `01310100` os quatro campos do cenário 6 e devolve ausência para `00000000`. Falha da leitura é a mesma ausência. Fora desses dois códigos a prova não consulta retorno.
- O **409** `registration_exists` corre no guard, depois da sessão e antes do schema do corpo. Vale para `multipart`, para `{}` e para corpo inválido.
- CNPJ, CPF e CEP perdem a pontuação antes da contagem de dígitos. CNPJ exige 14 dígitos e dígitos verificadores; CPF exige 11 e os dígitos verificadores. O agregado da spec passa. `123` cai na frase de inválido. Espaços nas pontas saem antes da obrigatoriedade. UF de 2 letras é gravada em maiúsculas. Opcional ausente ou vazio grava `null`. Site não tem formato.
- Os cinco arquivos aceitam `application/pdf`, `image/jpeg` e `image/png`, de 1 a 10.485.760 bytes. O parser aceita pelo menos 10.485.761 bytes para o **400** `O arquivo excede 10 MB.` sair do schema, em vez de um status de limite da plataforma. A foto não tem checagem de pixel.
- A declaração na tela é o controle nomeado com as palavras já publicadas, “declaração de veracidade”. O plano não publica a frase completa. O POST só segue com a string `true`.
- O wizard guarda o rascunho na memória da página. Não há rascunho no banco nem outra chave de sessão. **Editar** na revisão marca a seção para voltar à etapa 6 quando ela ficar válida.
- No **201**, `login-session` regrava a chave `confere.login` com o mesmo `token` e `has_registration` `true`. `/home` nesse booleano mostra o marcador e não chama o GET. O conteúdo da Home com cadastro não é desenhado.
- `documents` sai na ordem `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`. O conflito consulta CNPJ e CPF antes do insert e, quando os dois batem em outro cadastro, devolve um único **409** `identifier_conflict`.
- O banco da prova é `confere_cadastro_prova`, criado vazio no `postgres:18` do compose, com o SQL da spec 001 aplicado uma vez. `DATABASE_URL` da prova aponta para ele. O banco `confere` do volume e o `confere_login_prova` não entram nesta prova.

## Prova

Servidor de dados: `postgres:18` do compose, com `SHOW server_version_num` maior ou igual a `130000`. Cada cenário monta o próprio Dado e não herda linha nem token. Ao começar, a prova apaga as linhas de `email_sends`, `registration_documents`, `legal_representatives`, `bank_accounts`, `company_addresses`, `company_profiles`, `registrations`, `files` e `users`, na ordem que as FKs permitem, e esvazia o mapa de tokens.

A conta `convidado@exemplo.com`, quando o Dado a cita, entra por `INSERT` em `users` com `password_hash` de `senha-exemplo` gerado por `PasswordHasher` com `logN: 10`. O token dessa conta é o `token` do `POST /v1/auth/login` nesse processo, com `{"email":"convidado@exemplo.com","password":"senha-exemplo"}`. O hasher da prova HTTP e o do Nest na porta 3000 usam essa substituição.

**Cadastro gravado**, conferido por contagem e por leitura: uma `registrations` daquele `user_id` com `truth_declared_at` preenchido; uma linha em `company_profiles`, `company_addresses`, `legal_representatives` e `bank_accounts`; quatro `registration_documents`, uma por `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`; cinco `files`; zero `email_sends`. `users` não ganha linha.

**Nada gravado:** essas tabelas não ganham linha para a conta do Dado, e `users` permanece como estava.

O agregado de exemplo é o da spec, com arquivos entre 1 e 10.485.760 bytes, salvo quando o cenário fixa outro tamanho ou outro MIME. O corpo do **201** é lido como objeto Cadastro. A prova de cada cenário HTTP abaixo confere o status, o `error.code`, a `error.message` e o `error.fields` que o próprio Então nomeia.

A prova HTTP é Vitest e Supertest em `back-end/test/registration.e2e-spec.ts`, com `app.init()` e sem porta. A prova de tela usa o navegador em `http://localhost:3001`, contra o Nest em 3000. Cada cenário de tela começa com o `sessionStorage` no estado que o Dado descreve.

### Cenário 1 — Home vazia lista os 4 documentos

Prova de tela. Dado montado: a conta sem cadastro. A pessoa entra pelo login; `confere.login` guarda o token desse **200** e `has_registration` `false`. Quando `/home` abre, a rede mostra `GET /v1/registrations/me` com esse Bearer e **404**. `error.code` é `not_found`, `error.message` é `Cadastro não encontrado.` e `error.fields` não vem. A tela mostra “Você ainda não tem um cadastro salvo” e a checklist **O que você vai precisar** com Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário. Contrato social, CND, CRF, CNDT e plano de saúde não aparecem. Não há controle de visualizar, editar, excluir nem enviar. Nada fica gravado.

### Cenário 2 — Iniciar cadastro abre a empresa

Prova de tela. Dado montado: a Home vazia do cenário 1. A pessoa aciona **Iniciar cadastro**. A tela é Dados da empresa e mostra 1 de 6. A rede não mostra `POST /v1/registrations`. Nada fica gravado.

### Cenário 3 — Com cadastro salvo, a Home vazia não abre

Prova de tela. Dado montado: a conta e uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido, gravada antes do login. A pessoa entra pelo login. O **200** traz `has_registration` `true`. Quando `/home` abre, o marcador visível é **Home com cadastro**. “Você ainda não tem um cadastro salvo”, a checklist e **Iniciar cadastro** não são a tela aberta. A rede não mostra `GET /v1/registrations/me`. Não aparecem seções do cadastro, status de envio, histórico, download, **Atualizar dados**, **Excluir tudo** nem **Enviar por e-mail**. A contagem de `registrations` desse `user_id` continua 1.

### Cenário 4 — Sem sessão, o estado autenticado não abre

Prova de tela. Dado montado: `confere.login` ausente. A pessoa abre `http://localhost:3001/`, `http://localhost:3001/home` e `http://localhost:3001/cadastro`. Em cada abertura a tela é o login. A Home vazia e o wizard não aparecem. A rede não mostra `POST /v1/registrations`. Nada fica gravado.

### Cenário 5 — Etapa empresa

Prova de tela. Dado montado: a pessoa na etapa 1 de 6, sem cadastro, com as partes de empresa do agregado e com nome fantasia e site vazios. **Continuar** abre Endereço da empresa, etapa 2 de 6. A rede não mostra `POST /v1/registrations`. Nada fica gravado. Em seguida, cada tentativa recomeça na etapa 1: `company.cnpj`, `company.legal_name`, `company.opening_date`, `company.email` ou `company.phone` vazio mantém a etapa 1 de 6 e a tela mostra `Campo obrigatório.` nesse campo. `company.cnpj` `123` mostra `CNPJ inválido.` `company.email` `sem-arroba` mostra `E-mail inválido.` `company.opening_date` `12-05-2014` mostra `Data inválida.` Nesses casos a etapa não muda e o `POST` não sai.

### Cenário 6 — CEP com retorno preenche o endereço

Prova de tela. Dado montado: etapa 2 de 6 e o porto devolvendo, para `01310100`, `street` `Avenida Paulista`, `neighborhood` `Bela Vista`, `city` `São Paulo` e `uf` `SP`. A pessoa informa o CEP `01310100`. A rede mostra `GET /v1/postal-codes/01310100` com o Bearer. Logradouro, bairro, cidade e UF passam a esses quatro valores. O complemento não é preenchido por essa resposta. A pessoa altera logradouro, bairro, cidade e UF e os campos aceitam a alteração. Nada fica gravado.

### Cenário 7 — CEP sem retorno deixa o endereço manual

Prova de tela. Dado montado: etapa 2 de 6 e o porto sem retorno para `00000000`. A pessoa informa `00000000`. A rede mostra `GET /v1/postal-codes/00000000` com **404** e `error.message` `CEP não encontrado.` A tela mostra `CEP não encontrado.` e permanece na etapa 2 de 6. Logradouro, bairro, cidade e UF seguem editáveis. Com esses campos, o CEP de 8 dígitos e a UF de 2 letras preenchidos, **Continuar** abre Representante legal, etapa 3 de 6. Nada fica gravado. Com o CEP `123`, **Continuar** permanece na etapa 2 de 6, a tela mostra `CEP inválido.` e a rede não mostra `GET /v1/postal-codes/123`.

### Cenário 8 — Etapa representante

Prova de tela. Dado montado: etapa 3 de 6, com as partes do representante do agregado, inclusive a foto `image/jpeg` dentro do tamanho. **Continuar** abre Dados bancários, etapa 4 de 6. O `POST` não sai. Nada fica gravado. `files` continua sem linha para essa foto. Sem a foto, **Continuar** permanece na etapa 3 de 6 e a tela mostra `Arquivo obrigatório.` Com CPF `123`, a tela mostra `CPF inválido.` Com data `03/09/1986`, `Data inválida.` Com nome, RG ou cargo vazio, `Campo obrigatório.` A etapa não muda. Foto `image/gif`, foto de 0 bytes e foto com mais de 10.485.760 bytes, em três tentativas, mostram nesta ordem `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.` A mesma etapa com a foto `application/pdf` dentro do tamanho avança para a etapa 4 de 6.

### Cenário 9 — Etapa banco

Prova de tela. Dado montado: etapa 4 de 6, com banco, agência, conta com dígito e `account_type` `checking`. Tipo e chave PIX vazios. **Continuar** abre Documentos obrigatórios, etapa 5 de 6. O `POST` não sai. Nada fica gravado. Outra passagem com `account_type` `savings` também abre a etapa 5 de 6. Com só `pix_key_type` ou só `pix_key`, a etapa não muda e a tela mostra `Informe o tipo e a chave PIX, ou omita os dois.` Com `account_type` `corrente`, a tela mostra `Valor inválido.` Com banco, agência, conta ou tipo vazio, a tela mostra `Campo obrigatório.`

### Cenário 10 — Etapa documentos

Prova de tela. Dado montado: etapa 5 de 6, com os quatro arquivos do agregado. **Continuar** abre Revisão e envio, etapa 6 de 6. O `POST` não sai. Nada fica gravado. `files` e `registration_documents` não ganham linha. Sem um dos quatro slots, a etapa não muda e a tela mostra `Arquivo obrigatório.` nesse slot. Em três tentativas, arquivo que não é PDF, JPG ou PNG, arquivo de 0 bytes e arquivo acima de 10.485.760 bytes mostram `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`

### Cenário 11 — Voltar não grava

Prova de tela. Dado montado: etapa 2 de 6, com a etapa 1 válida no cliente e nada gravado. **Voltar** abre Dados da empresa, etapa 1 de 6, com os dados já informados nessa etapa. Nada fica gravado. Na etapa 1 de 6, **Voltar** abre a Home vazia do cenário 1. O `POST` não sai.

### Cenário 12 — Nada persiste antes da confirmação

Prova de tela. Dado montado: a conta sem cadastro e o porto com o retorno do cenário 6. A pessoa percorre as etapas 1 a 5 com o agregado de exemplo, a etapa de endereço consulta o CEP, os cinco arquivos ficam escolhidos e a revisão abre, sem confirmar. A rede não mostra `POST /v1/registrations` nem `POST /v1/registrations/me/email-sends`. Nada fica gravado.

### Cenário 13 — Revisão mostra as seções e a correção volta à revisão

Prova de tela. Dado montado: etapa 6 de 6, com o agregado no cliente e nada gravado. A revisão mostra empresa, endereço, representante, banco e documentos com esses dados. **Editar** na empresa, `company.trade_name` alterado para `Padaria Nova` e a etapa concluída válida devolvem à etapa 6 de 6, e o resumo da empresa mostra `Padaria Nova`. O `POST` não sai. Nada fica gravado.

### Cenário 14 — Sem declaração, confirmar não salva

Prova de tela. Dado montado: a revisão do cenário 13, com a declaração desmarcada. A pessoa confirma o salvamento. A rede não mostra `POST /v1/registrations`. A tela permanece na etapa 6 de 6. Nada fica gravado.

### Cenário 15 — Voltar ao painel não grava

Prova de tela. Dado montado: a revisão do cenário 13. **Voltar ao painel** abre a Home vazia do cenário 1. O `POST` não sai. Nada fica gravado.

### Cenário 16 — Seção incompleta na revisão não conclui

Prova de tela. Dado montado: a revisão do cenário 13. **Editar** na empresa deixa `company.legal_name` vazio. A pessoa tenta concluir a etapa e confirma o salvamento. A etapa da empresa mostra `Campo obrigatório.` em `company.legal_name`. O `POST` não sai. O marcador **Home com cadastro** não abre. Nada fica gravado.

### Cenário 17 — Confirmar com declaração abre a Home com cadastro

Prova de tela. Dado montado: a revisão do cenário 13, declaração marcada, agregado de exemplo no cliente. A pessoa confirma. A rede mostra `POST /v1/registrations` com o Bearer, `Content-Type: multipart/form-data` e `truth_declared` `true`, e a resposta é **201**. A tela aberta é o marcador **Home com cadastro**. A Home vazia não é a tela aberta. A rede não mostra `POST /v1/registrations/me/email-sends` nem `GET /v1/registrations/me` depois do **201**. `confere.login` guarda o mesmo `token` e `has_registration` `true`. O cadastro fica gravado. `email_sends` permanece com zero linhas.

### Cenário 18 — Falha ao persistir permanece na revisão

Prova de tela. Dado montado: a revisão do cenário 17, com a declaração marcada. O Nest desta passagem usa o escritor que, dentro da transação aberta, falha antes do commit. A pessoa confirma. A resposta é **500**. `error.code` é `persist_failed`, `error.message` é `Não foi possível salvar o cadastro.` e `error.fields` não vem. A tela permanece na Revisão e envio e mostra `Não foi possível salvar o cadastro.` O marcador **Home com cadastro** não abre. Nada fica gravado.

### Cenário 19 — CNPJ ou CPF de outro cadastro não abre a Home com cadastro

Prova de tela. Três arranjos, cada um no próprio Dado. Nos três, `convidado@exemplo.com` não tem cadastro e a revisão está pronta para confirmar com a declaração marcada. No primeiro, outra conta já tem cadastro com `company.cnpj` `11222333000181` e CPF diferente de `52998224725`. No segundo, o outro cadastro tem `legal_representative.cpf` `52998224725` e CNPJ diferente de `11222333000181`. No terceiro, o outro cadastro tem esse CNPJ e esse CPF. A pessoa confirma. No primeiro, o `POST` responde **409** `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. No segundo, **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. No terceiro, um único **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`. Em cada arranjo o marcador **Home com cadastro** não abre, a tela mostra essa `error.message`, nada fica gravado para `convidado@exemplo.com` e o outro cadastro permanece como estava.

### Cenário 20 — Sessão perdida no meio do wizard

Prova de tela. Dado montado: etapa 4 de 6, etapas anteriores válidas no cliente, nada gravado, `confere.login` presente. A prova remove a chave. A pessoa aciona **Continuar**. A tela aberta é o login. A rede não mostra `POST /v1/registrations`. Nada fica gravado.

### Cenário 21 — GET do cadastro quando não há cadastro

Prova HTTP. Dado montado: a conta sem cadastro e o token dessa conta. `GET /v1/registrations/me` com `Authorization: Bearer` desse token responde **404**. `error.code` é `not_found`, `error.message` é `Cadastro não encontrado.` e a chave `error.fields` não existe. Nada fica gravado.

### Cenário 22 — GET do cadastro sem sessão

Prova HTTP. Dado montado: a conta sem cadastro. `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization: Bearer invalido`, respondem **401**. `error.code` é `unauthenticated`, `error.message` é `Sessão ausente ou expirada.` e `error.fields` não vem. Nada fica gravado.

### Cenário 23 — GET do CEP com retorno

Prova HTTP. Dado montado: o token da conta sem cadastro e o porto com o retorno do cenário 6. `GET /v1/postal-codes/01310100` com o Bearer responde **200**. O JSON tem `postal_code` `01310100`, `street` `Avenida Paulista`, `neighborhood` `Bela Vista`, `city` `São Paulo` e `uf` `SP`. O corpo serializado não contém `complement`, `password`, `password_hash` nem `storage_key`. Nada fica gravado. Noutro arranjo, a mesma conta já tem uma linha em `registrations` com `truth_declared_at` preenchido. A prova lê essa linha, repete o GET e recebe **200** com esses campos. A segunda leitura devolve a mesma linha.

### Cenário 24 — GET do CEP sem retorno, path inválido ou sem sessão

Prova HTTP. Dado montado: o token da conta e o porto sem retorno para `00000000`. `GET /v1/postal-codes/00000000` com o Bearer responde **404**. `error.code` é `not_found`, `error.message` é `CEP não encontrado.` e `error.fields` não vem. Nada fica gravado. `GET /v1/postal-codes/01310-100` e `GET /v1/postal-codes/123`, com o mesmo Bearer, respondem **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `postal_code` com `message` `CEP inválido.` `GET /v1/postal-codes/01310100` sem `Authorization` responde **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` não vem.

### Cenário 25 — POST grava o agregado de exemplo

Prova HTTP. Dado montado: a conta sem cadastro, o token, e nenhum outro cadastro com o CNPJ `11222333000181` ou o CPF `52998224725`. `POST /v1/registrations` com o Bearer, `multipart/form-data` e o agregado de exemplo, inclusive `truth_declared` `true`, responde **201**. `id` é UUID não vazio. `created_at` e `updated_at` coincidem e os dois, junto com `truth_declared_at`, estão em ISO-8601 com sufixo `Z`. `truth_declared_at` não é vazio. `email_send_status.state` é `not_sent` e `email_send_status.last_sent_at` é `null`. `company.cnpj` é `11222333000181`, `company.legal_name` é `Padaria Exemplo Ltda`, `company.trade_name` é `Padaria Exemplo`, `company.opening_date` é `2014-05-12`, `company.email` é `contato@padariaexemplo.com.br`, `company.phone` é `11987654321` e `company.website` é `https://padariaexemplo.com.br`. `address.postal_code` é `01310100`, `address.street` é `Avenida Paulista`, `address.neighborhood` é `Bela Vista`, `address.city` é `São Paulo`, `address.uf` é `SP` e `address.complement` é `Sala 12`. `legal_representative.full_name` é `Maria Souza`, `legal_representative.cpf` é `52998224725`, `legal_representative.rg` é `123456789 SSP/SP`, `legal_representative.birth_date` é `1986-09-03` e `legal_representative.role` é `Sócia-administradora`. `legal_representative.photo` traz `id` UUID, `mime_type` `image/jpeg`, `original_filename` `foto-3x4.jpg`, `size_bytes` igual ao arquivo enviado, `download_path` `/v1/files/{id}` desse `id` e `created_at` em ISO-8601 com sufixo `Z`. `bank_account.bank_name` é `Banco do Brasil`, `bank_account.agency` é `1234-5`, `bank_account.account_number` é `123456-7`, `bank_account.account_type` é `checking`, `bank_account.pix_key_type` é `email` e `bank_account.pix_key` é `contato@padariaexemplo.com.br`. `documents` tem quatro itens, nesta ordem, `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`. Cada `file` traz `id` UUID, o `mime_type` e o `original_filename` do agregado, `size_bytes` do arquivo enviado, `download_path` `/v1/files/{id}` e `created_at` em ISO-8601 com sufixo `Z`. O corpo serializado não contém `password`, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. O cadastro fica gravado. A contagem de `users` não aumenta.

### Cenário 26 — POST sem opcionais grava null

Prova HTTP. Dado montado: a conta sem cadastro e o token. O pedido é o agregado sem `company.trade_name`, sem `company.website`, sem `address.complement`, sem `bank_account.pix_key_type` e sem `bank_account.pix_key`, com `truth_declared` `true`. A resposta é **201**. Esses cinco valores são `null`. O cadastro fica gravado, com uma linha em `bank_accounts` e o par PIX nulo. Noutro pedido, com a conta sem cadastro e essas cinco partes presentes e vazias, a resposta também é **201** e esses cinco valores são `null`.

### Cenário 27 — POST normaliza espaços e UF

Prova HTTP. Dado montado: a conta sem cadastro e o token. O agregado vai com `company.legal_name` `  Padaria Exemplo Ltda  ` e `address.uf` `sp`, e `truth_declared` `true`. A resposta é **201**. `company.legal_name` é `Padaria Exemplo Ltda` e `address.uf` é `SP`. O cadastro fica gravado. Noutro pedido, com a conta sem cadastro e `company.legal_name` só com espaços, a resposta é **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `company.legal_name` com `message` `Campo obrigatório.` Nada fica gravado.

### Cenário 28 — POST aceita foto PDF dentro do tamanho

Prova HTTP. Dado montado: a conta sem cadastro e o token. `legal_representative.photo` é `foto-3x4.pdf`, `application/pdf`, com 10.485.760 bytes. O restante é o agregado, com `truth_declared` `true`. A resposta é **201**. `legal_representative.photo.mime_type` é `application/pdf`, `legal_representative.photo.original_filename` é `foto-3x4.pdf` e `legal_representative.photo.size_bytes` é `10485760`. O cadastro fica gravado.

### Cenário 29 — POST sem declaração não grava

Prova HTTP. Dado montado: a conta sem cadastro e o token. Três pedidos com o agregado: `truth_declared` `false`, `truth_declared` ausente e `truth_declared` `yes`. Cada um responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `truth_declared` com `message` `A declaração de veracidade é obrigatória.` Nada fica gravado.

### Cenário 30 — POST recusa campo inválido

Prova HTTP. Dado montado: a conta sem cadastro e o token. O agregado com `truth_declared` `true`, `company.cnpj` vazio e `company.email` `sem-arroba` responde **400**, `validation_error`, `error.message` `Há campos inválidos.` `error.fields` inclui `company.cnpj` com `Campo obrigatório.` e `company.email` com `E-mail inválido.` Nada fica gravado. Com o restante do agregado válido, cada pedido abaixo responde **400** e não responde **201** nem **409**, e nada fica gravado: `company.cnpj` `123` inclui `company.cnpj` com `CNPJ inválido.`; `legal_representative.cpf` `123` inclui `legal_representative.cpf` com `CPF inválido.`; `address.postal_code` `123` inclui `address.postal_code` com `CEP inválido.`; `company.opening_date` `12-05-2014` inclui `company.opening_date` com `Data inválida.`; `address.uf` `SPP` inclui `address.uf` com `UF inválida.`; `bank_account.account_type` `corrente` inclui `bank_account.account_type` com `Valor inválido.`

### Cenário 31 — POST recusa arquivo ausente, tipo, vazio ou acima de 10 MB

Prova HTTP. Dado montado: a conta sem cadastro e o token. O restante é o agregado com `truth_declared` `true`. Sem a parte `legal_representative.photo`, a resposta é **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `legal_representative.photo` com `message` `Arquivo obrigatório.` Nada fica gravado. Sem `documents.bank_proof`, `error.fields` inclui `documents.bank_proof` com `Arquivo obrigatório.` `documents.cnpj_card` com MIME `text/plain` inclui `documents.cnpj_card` com `O arquivo deve ser PDF, JPG ou PNG.` `documents.bank_proof` com 0 bytes inclui `documents.bank_proof` com `Arquivo vazio.` `documents.legal_rep_id` com 10.485.761 bytes inclui `documents.legal_rep_id` com `O arquivo excede 10 MB.` Cada pedido responde **400** e nada fica gravado.

### Cenário 32 — POST recusa PIX pela metade e parte desconhecida

Prova HTTP. Dado montado: a conta sem cadastro e o token. O agregado com `truth_declared` `true`, `bank_account.pix_key_type` `email` e sem `bank_account.pix_key` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui a mensagem `Informe o tipo e a chave PIX, ou omita os dois.` Nada fica gravado. O agregado válido mais uma parte `extra` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, sem **201**. Nada fica gravado.

### Cenário 33 — POST sem sessão

Prova HTTP. Dado montado: a conta sem cadastro. `POST /v1/registrations` com o agregado, sem `Authorization`, e de novo com `Authorization: Bearer invalido`, respondem **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, sem `error.fields`. Não há **201**. Nada fica gravado. Noutro arranjo a conta já tem o cadastro gravado e o pedido vai sem `Authorization`. A resposta é o mesmo **401**, não **409**. A linha existente permanece a única.

### Cenário 34 — Segundo POST do mesmo usuário não cria outra linha

Prova HTTP. Dado montado: a conta com o cadastro gravado do agregado de exemplo, criado neste Dado por um `POST` **201** e então deixado quieto. A prova anota as contagens de `registrations`, dos filhos, de `files` e de `email_sends`, e a linha de `users`. O segundo `POST /v1/registrations` com o Bearer e o agregado responde **409**. `error.code` é `registration_exists`, `error.message` é `Este usuário já possui um cadastro.` e `error.fields` não vem. O mesmo **409**, e não **400**, ocorre quando o corpo é `{}` e quando `company.cnpj` é `123`. `registrations` continua com uma linha para esse `user_id`. Filhos, `files` e `email_sends` permanecem como anotados. `users` não ganha linha.

### Cenário 35 — POST com CNPJ ou CPF de outro cadastro

Prova HTTP. Três arranjos, cada um no próprio Dado. A conta que pede o POST é `convidado@exemplo.com`, sem cadastro, com o token dela. A outra conta é outra linha de `users`, com e-mail diferente, e o cadastro dela é inserido com as linhas de um cadastro gravado. No primeiro, esse outro cadastro tem `company.cnpj` `11222333000181` e CPF diferente de `52998224725`. O `POST` do agregado com o token de `convidado@exemplo.com` responde **409** `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. Nada fica gravado para `convidado@exemplo.com`. O outro cadastro permanece. No segundo, o outro cadastro tem o CPF `52998224725` e um CNPJ diferente. A resposta é **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. Nada fica gravado para `convidado@exemplo.com`. No terceiro, o outro cadastro tem esse CNPJ e esse CPF. A resposta é um único **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`. Nada fica gravado para `convidado@exemplo.com`.

### Cenário 36 — POST que não conclui a gravação

Prova HTTP. Dado montado: a conta sem cadastro, o token e o agregado válido com `truth_declared` `true`. O escritor desta passagem falha dentro da transação, antes do commit. A resposta é **500**. `error.code` é `persist_failed`, `error.message` é `Não foi possível salvar o cadastro.` e `error.fields` não vem. Nada fica gravado. Não há linha parcial em `registrations`, nos filhos nem em `files`.

A definição de pronto fecha quando os trinta e seis cenários passaram e o diff desta entrega contém a Home vazia, o wizard e as três rotas. Não contém schema, migration, ORM, nome de provedor de CEP, **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}`, `PUT`, `DELETE`, envio de e-mail, checklist de 9 documentos nem o conteúdo da Home com cadastro.

## Ordem

1. Acrescentar o mapa do token no **200** do login, o guard local das rotas novas e os ramos novos do filtro de envelope, sem mudar o JSON do login.
2. Gravar `GET /v1/registrations/me` no **404** e `GET /v1/postal-codes/{postal_code}` com o porto de leitura.
3. Gravar `POST /v1/registrations`: schema, conflitos, transação, binário fora do banco e **201** com o objeto Cadastro.
4. Gravar a Home vazia no **404**, o marcador quando `has_registration` é `true`, e o wizard até o `POST`.
5. Criar `confere_cadastro_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários 21 a 36 no Supertest.
6. Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários 1 a 20 no navegador, com o escritor que falha só no cenário 18.
7. Rodar de novo o e2e já existente de `POST /v1/auth/login` e apagar `confere_cadastro_prova`.

## Riscos

- **Guard global.** Um `APP_GUARD` que leia `Authorization` antes do handler de login transforma o `POST /v1/auth/login` com Bearer inválido em **401** e reprova o cenário 1 da spec 002. Esta entrega não registra esse guard. A sessão das rotas novas é um guard local. Se o único meio de resolver o Bearer for o guard global do pacote de autenticação, a implementação para e relata isso, com o login ainda exigindo **200**.
- **Uma classe para os dois 401.** `UnauthorizedException` hoje sai como `invalid_credentials` e `E-mail ou senha inválidos.` Reusar essa classe na sessão troca a frase dos cenários 22, 24 e 33, ou a do login. A sessão usa outra exceção, e o ramo antigo do filtro permanece.
- **Mapa em outro processo.** Token emitido no Supertest não existe no Nest da porta 3000. Cada prova obtém o Bearer no processo que vai recebê-lo. Dois Nests ao mesmo tempo no mesmo mapa não existem; o mapa é memória do processo.
- **Interceptor que altera o login.** Se o interceptor substituir o corpo, lançar no **200** ou passar a ler `Authorization`, o e2e do login reprova. Ele só acrescenta o par na memória e devolve o corpo que o handler já produziu.
- **404 tratado como logout.** `GET /v1/registrations/me` **404** é cadastro ausente. Levar esse **404** ao login expulsa a pessoa da Home vazia. Só **401**, ou a chave `confere.login` ausente, abre o login.
- **GET 200 nesta entrega.** Serializar o Cadastro em `GET /v1/registrations/me`, ou pintar seções, status, histórico, download, **Atualizar dados**, **Excluir tudo** ou **Enviar por e-mail**, cumpre item fora de escopo. Com `has_registration` `true` a Home não chama esse GET. O método desta entrega não serializa o Cadastro.
- **Flag antiga depois do 201.** Navegar a `/home` com `has_registration` ainda `false` chama o GET. A linha acabou de nascer e o **200** não existe nesta entrega, então a Home vazia voltaria a abrir. O **201** regrava o booleano na mesma chave antes da navegação.
- **Linha antes do POST.** Persistir em **Iniciar cadastro**, **Continuar**, **Voltar**, **Editar**, **Voltar ao painel**, na consulta de CEP ou na confirmação sem `truth_declared` `true` reprova os cenários 2, 5 a 16. Esses gestos não chamam `POST /v1/registrations`.
- **Validação antes do 409 do mesmo usuário.** Rodar o schema antes de `registration_exists` faz `{}` e `company.cnpj` `123` responderem **400** no cenário 34. A checagem da linha deste `user_id` ocorre antes do schema. Sessão ausente continua antes dela, para o cenário 33 responder **401** e não **409**.
- **201 no segundo POST.** `@Post()` sem a checagem da linha cria outra `registrations` ou esbarra no UNIQUE e vira **500**. O guard responde **409** `registration_exists` e não insere.
- **Linha parcial no 500.** Insert sem a mesma transação, ou commit antes da falha, deixa linha em `registrations`, nos filhos ou em `files` e reprova os cenários 18 e 36. A falha da prova ocorre dentro da transação aberta; o `ROLLBACK` desfaz as linhas e os binários da tentativa são apagados.
- **Conflito engolido pelo 500.** Estourar o UNIQUE de CNPJ ou CPF como exceção genérica responde **500** `persist_failed` nos cenários 19 e 35. A consulta dos dois identificadores ocorre depois da validação e antes do insert, e os dois juntos saem num único `identifier_conflict`.
- **Frases do Nest.** O corpo `{ statusCode, message, error }` reprova **400**, **401**, **404**, **409** e **500**. O filtro no módulo reescreve esses casos. Pipe ou filtro só em `main.ts` não entram na prova HTTP.
- **Limite do parser.** Um teto de 10.485.760 bytes recusa o arquivo de 10.485.761 com status que não é o **400** da spec, e recusa o arquivo válido de 10.485.760 do cenário 28. O parser aceita ao menos um byte além do máximo do contrato.
- **Provedor nomeado.** Chamada de rede no lugar do porto faz `01310100` e `00000000` dependerem de um nome que esta entrega não escolhe. Os dois processos da prova usam o porto com esses dois retornos.
- **ORM e tabela nova.** Entidade, migration ou tabela de sessão implementam item fora de escopo. A escrita fica no `pg`, na transação, sobre o DDL da spec 001.
- **Banco.** O volume `confere_postgres_data` pode já ter objetos em `confere`. A prova só usa `confere_cadastro_prova`. Sessão aberta nesse banco impede o `DROP DATABASE`; as sessões fecham antes. Duas provas ao mesmo tempo no mesmo nome se atropelam; corre uma por vez. O e2e do login continua em `confere_login_prova`.
- **Portas.** Nest e Next, os dois em 3000, impedem a prova de tela. O Next fica em 3001 e o encaminhamento já existente aponta para o Nest em 3000.
- **Cenário 18 deixa o escritor quebrado.** Se o Nest dos cenários 17 e 19 sobe com o escritor que falha, o **201** não acontece. O escritor que falha vale só para a passagem dos cenários 18 e 36.
