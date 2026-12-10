# Spec 003 — Implementar o primeiro cadastro até salvar

- Task: https://app.clickup.com/t/86e42nn6k
- Objetivo: A pessoa autenticada sem cadastro percorre a Home vazia e o wizard e, só depois da revisão com a declaração marcada, o cadastro passa a existir e a tela aberta é a Home com cadastro.
- Fontes: `specs/constitution.md` (arquivo ausente no repositório; nenhuma regra de constituição entrou nesta spec), `docs/prd.md`, `docs/documento-requisitos.md`, `docs/documentacao-endpoints.md`, `docs/modelo-banco.md`, `docs/mapeamento-fluxos-prototipo.md`, descrição da task [Implementar o primeiro cadastro até salvar](https://app.clickup.com/t/86e42nn6k)

## Dentro do escopo

A Home vazia no Next.js (`front-end`), para a pessoa autenticada sem linha em `registrations`: o texto “Você ainda não tem um cadastro salvo”, a checklist **O que você vai precisar** com os 4 documentos e **Iniciar cadastro**, que abre a etapa Dados da empresa. Visualizar, editar, excluir e enviar não ficam disponíveis nesse estado.

O wizard no cliente, na ordem empresa, endereço, representante, banco, documentos e revisão. Cada etapa de formulário mostra “N de 6” e só avança com **Continuar** quando os obrigatórios dessa etapa estão válidos. **Voltar** retorna à etapa anterior. Na revisão, as seções entram no resumo, **Editar** reabre a seção e devolve à revisão com ela atualizada, a confirmação exige a declaração de veracidade marcada, e **Voltar ao painel** volta à Home vazia. Foto, documentos e os demais campos permanecem no cliente até o `POST`.

No NestJS (`back-end`):

- `GET /v1/registrations/me` com **404** quando o usuário autenticado não tem cadastro. Esse **404** é o estado vazio da Home (R02). A checklist não é rota.
- `GET /v1/postal-codes/{postal_code}` na etapa de endereço (R03). Com retorno, preenche logradouro, bairro, cidade e UF. Sem retorno, o endereço segue manual. A consulta não grava cadastro.
- `POST /v1/registrations` (R04), `multipart/form-data`, com o agregado inteiro e `truth_declared` na string `true`. Sucesso grava uma linha em `registrations` mais os filhos do modelo e responde **201**. A tela sai da revisão e abre a Home com cadastro.

A conta usada já existe. Esta spec não cria linha em `users`.

## Fora do escopo

- Login, criação de conta, recuperação de senha, logout e renovação de token. A task [Implementar o login do usuário convidado](https://app.clickup.com/t/86e42nn6e) permanece como está.
- Schema, migration e qualquer tabela nova, inclusive rascunho. O DDL permanece o da spec 001. Escolha de ORM e o nome do provedor de CEP.
- O **200** de `GET /v1/registrations/me`, `GET /v1/files/{id}` e `GET /v1/registrations/me/email-sends`. O conteúdo da Home com cadastro — seções do que foi salvo, status de envio, histórico, download, **Atualizar dados**, **Editar** a partir da Home, **Excluir tudo** e **Enviar por e-mail** — é a task [Implementar a consulta do cadastro salvo](https://app.clickup.com/t/86e42nn6m) e as tasks de edição, exclusão e envio.
- `PUT /v1/registrations/me` (R06), `DELETE /v1/registrations/me` (R07) e `POST /v1/registrations/me/email-sends` (R08). O **409** `registration_exists` desta spec não cria outra linha; seguir desse **409** para o `PUT` é a edição, não esta task.
- Checklist de 9 documentos. Adequação desktop do protótipo.

O **201** de `POST /v1/registrations` devolve o objeto Cadastro, com `download_path`. Entregar esse JSON é desta task. Cumprir o `GET` do arquivo e pintar a Home com cadastro ficam nas tasks acima.

## Decisões já fechadas

| Decisão | Escolha |
| --- | --- |
| Onde o código mora | NestJS em `back-end`, Next.js em `front-end` |
| Quem usa | Pessoa autenticada. Sem sessão, o estado autenticado não abre e a pessoa volta ao login |
| Home vazia | Sem linha em `registrations` para o `user_id`. Checklist = Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal, comprovante bancário |
| Gatilho do formulário | **Iniciar cadastro**. Não há `POST` nesse gesto |
| Ordem | Dados da empresa (1 de 6), Endereço da empresa (2 de 6), Representante legal (3 de 6), Dados bancários (4 de 6), Documentos obrigatórios (5 de 6), Revisão e envio (6 de 6) |
| Avanço | Só com os obrigatórios da etapa atual válidos. **Voltar** no formulário retorna à etapa anterior; na empresa, a anterior é a Home vazia |
| Revisão | Resumo das cinco seções. **Editar** reutiliza a validação da etapa e devolve à revisão. **Voltar ao painel** volta à Home sem gravar. Confirmar exige a declaração marcada |
| Rota de leitura do vazio | `GET /v1/registrations/me`, `Authorization: Bearer`. Sem cadastro: **404**, `error.code = not_found`, `error.message = Cadastro não encontrado.` |
| Rota de CEP | `GET /v1/postal-codes/{postal_code}`, pessoa autenticada, com ou sem cadastro. Path com exatamente 8 dígitos. **200** com `postal_code`, `street`, `neighborhood`, `city`, `uf`. Sem retorno, inclusive falha do provedor: **404**, `error.message = CEP não encontrado.` Path fora de 8 dígitos: **400** |
| Rota de salvar | `POST /v1/registrations`, `Content-Type: multipart/form-data`, pessoa autenticada sem cadastro. Partes com o nome da coluna e o prefixo da seção. `truth_declared` é a string `true` |
| Sucesso do POST | **201** com o objeto Cadastro. `created_at` e `updated_at` coincidem. `truth_declared_at` é o instante do aceite, ISO-8601 em UTC com sufixo `Z`. `email_send_status.state = not_sent` e `last_sent_at = null`. `documents` vem nesta ordem: `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof` |
| O que o POST grava | Uma linha em `registrations` (`user_id` UNIQUE, `truth_declared_at` preenchido) e uma em `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`. Quatro linhas em `registration_documents`, uma por `document_type`. Cinco linhas em `files` (foto e quatro documentos). Nenhuma em `email_sends`. Binário fora do banco |
| O que não sai no JSON | `password_hash`, senha em claro, `storage_key` e os ids de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` e `registration_documents`. Entram `registrations.id` e `files.id`. `download_path` é `/v1/files/{id}` |
| Normalização | Espaços nas pontas saem. CNPJ, CPF e CEP podem chegar com pontuação; grava e responde só os dígitos. UF entra com 2 letras e é gravada em maiúsculas. Opcional ausente ou vazio grava `null` |
| Obrigatórios da empresa | `company.cnpj` (14 dígitos e dígitos verificadores), `company.legal_name`, `company.opening_date` (`YYYY-MM-DD`), `company.email` (formato válido), `company.phone` (texto não vazio). `trade_name` e `website` são opcionais, sem formato publicado para o site |
| Obrigatórios do endereço | `address.postal_code` (8 dígitos), `street`, `neighborhood`, `city`, `uf` (2 letras). `complement` é opcional. O CEP não devolve complemento |
| Obrigatórios do representante | `legal_representative.photo`, `full_name`, `cpf` (11 dígitos e dígitos verificadores), `rg` (texto livre), `birth_date`, `role` |
| Obrigatórios do banco | `bank_name`, `agency`, `account_number`, `account_type` `checking` ou `savings`. PIX entra com `pix_key_type` e `pix_key` juntos, ou fica de fora. Enum de tipo de chave: `cpf`, `cnpj`, `email`, `phone`, `random` |
| Cinco arquivos | Partes `legal_representative.photo`, `documents.cnpj_card`, `documents.company_address_proof`, `documents.legal_rep_id`, `documents.bank_proof`. MIME `application/pdf`, `image/jpeg` ou `image/png`. Tamanho de 1 a 10.485.760 bytes. A foto 3×4 usa essa mesma regra de arquivo; o contrato não publica largura nem altura |
| Antes do POST | Nenhuma linha nova em `registrations`, filhos, `files` ou `email_sends`. `GET` de CEP não grava |
| Segundo POST do mesmo usuário | **409**, `error.code = registration_exists`, `error.message = Este usuário já possui um cadastro.`, antes de validar o corpo. A linha existente permanece. Não nasce outra |
| CNPJ ou CPF de outro cadastro | Depois da validação. **409** `cnpj_conflict`, `cpf_conflict` ou, se os dois conflitam no mesmo pedido, `identifier_conflict`. Este usuário não ganha linha |
| Falha ao persistir | **500**, `error.code = persist_failed`, `error.message = Não foi possível salvar o cadastro.` Nenhuma linha de cadastro, arquivo ou envio fica gravada. A pessoa permanece na revisão |
| Ordem do status | 1. sessão **401**; 2. `/me` inexistente **404**, antes do corpo; 3. no `POST`, cadastro deste usuário **409** `registration_exists`, antes do corpo; 4. validação **400**; 5. CNPJ ou CPF de outro cadastro **409**; 6. falha ao persistir **500** |
| Sessão ausente ou expirada | **401**, `error.code = unauthenticated`, `error.message = Sessão ausente ou expirada.` |
| Validação | **400**, `error.code = validation_error`, `error.message = Há campos inválidos.` `error.fields` lista todos os problemas dessa classe. Parte que o contrato não lista entra nesse **400** |
| Mensagens de campo | Obrigatório vazio: `Campo obrigatório.` E-mail: `E-mail inválido.` CNPJ: `CNPJ inválido.` CPF: `CPF inválido.` CEP fora de 8 dígitos: `CEP inválido.` Data: `Data inválida.` UF: `UF inválida.` Enum: `Valor inválido.` PIX pela metade: `Informe o tipo e a chave PIX, ou omita os dois.` Declaração diferente de `true`: `A declaração de veracidade é obrigatória.` Arquivo ausente: `Arquivo obrigatório.` Tipo: `O arquivo deve ser PDF, JPG ou PNG.` Acima de 10 MB: `O arquivo excede 10 MB.` Arquivo de 0 bytes: `Arquivo vazio.` |
| Onde `error.fields` entra | Em `validation_error` e nos conflitos de CNPJ/CPF. Não entra em `unauthenticated`, `not_found`, `registration_exists` nem `persist_failed` |

## Decisões em aberto

Nenhuma.

O prazo do token não está publicado. O efeito já está fechado: sessão ausente ou tratada como expirada devolve a pessoa ao login, com **401** `unauthenticated` na rota autenticada. Os cenários abaixo não usam uma duração.

O provedor de CEP, a dimensão em pixels da foto 3×4 e a frase completa da declaração não estão publicados. Os cenários usam o que o contrato já nomeia: **200** ou **404** na consulta, tipo e tamanho do arquivo, e a declaração marcada ou não (`truth_declared=true`). Os percentuais aproximados do mapeamento (“~17%” e os seguintes) não entram nos cenários; entra o “N de 6”.

## Cenários de aceite

Cada cenário usa só o próprio Dado. A pessoa, quando o cenário de tela a cita, já está autenticada com o token do login, salvo quando o Dado diz que não há sessão. A conta desse token é `users.email = convidado@exemplo.com`, já existente, sem linha em `registrations`, salvo quando o Dado cria essa linha ou fala de outra conta.

**Agregado de exemplo.** Partes do `POST /v1/registrations` publicado em `docs/documentacao-endpoints.md`. Cada arquivo tem entre 1 e 10.485.760 bytes.

| Parte | Valor no pedido |
| --- | --- |
| `company.cnpj` | `11.222.333/0001-81` |
| `company.legal_name` | `Padaria Exemplo Ltda` |
| `company.trade_name` | `Padaria Exemplo` |
| `company.opening_date` | `2014-05-12` |
| `company.email` | `contato@padariaexemplo.com.br` |
| `company.phone` | `11987654321` |
| `company.website` | `https://padariaexemplo.com.br` |
| `address.postal_code` | `01310-100` |
| `address.street` | `Avenida Paulista` |
| `address.neighborhood` | `Bela Vista` |
| `address.city` | `São Paulo` |
| `address.uf` | `SP` |
| `address.complement` | `Sala 12` |
| `legal_representative.full_name` | `Maria Souza` |
| `legal_representative.cpf` | `529.982.247-25` |
| `legal_representative.rg` | `123456789 SSP/SP` |
| `legal_representative.birth_date` | `1986-09-03` |
| `legal_representative.role` | `Sócia-administradora` |
| `legal_representative.photo` | `foto-3x4.jpg`, `image/jpeg` |
| `bank_account.bank_name` | `Banco do Brasil` |
| `bank_account.agency` | `1234-5` |
| `bank_account.account_number` | `123456-7` |
| `bank_account.account_type` | `checking` |
| `bank_account.pix_key_type` | `email` |
| `bank_account.pix_key` | `contato@padariaexemplo.com.br` |
| `documents.cnpj_card` | `cartao-cnpj.pdf`, `application/pdf` |
| `documents.company_address_proof` | `comprovante-endereco.pdf`, `application/pdf` |
| `documents.legal_rep_id` | `identidade.png`, `image/png` |
| `documents.bank_proof` | `comprovante-bancario.jpg`, `image/jpeg` |
| `truth_declared` | `true` |

Nenhum outro cadastro usa o CNPJ `11222333000181` nem o CPF `52998224725`, salvo quando o Dado diz o contrário.

**Cadastro gravado.** Onde um Então fala em cadastro gravado para essa conta: uma linha em `registrations` com esse `user_id` e `truth_declared_at` preenchido; uma linha em cada tabela `company_profiles`, `company_addresses`, `legal_representatives` e `bank_accounts`; quatro linhas em `registration_documents`, uma para cada `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`; cinco linhas em `files`; zero linhas em `email_sends`. `users` não ganha linha.

**Nada gravado.** Onde um Então fala em nada gravado: `registrations`, `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts`, `registration_documents`, `files` e `email_sends` não ganham linha para essa conta, e `users` permanece como estava.

### Cenário 1 — Home vazia lista os 4 documentos

- Dado: a conta sem cadastro, na Home, com token guardado.
- Quando: a Home vazia abre.
- Então: a tela mostra “Você ainda não tem um cadastro salvo” e a checklist **O que você vai precisar** com Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário.
- E: contrato social, CND, CRF, CNDT e plano de saúde não entram nessa checklist. Visualizar, editar, excluir e enviar não estão disponíveis. Nada fica gravado.

### Cenário 2 — Iniciar cadastro abre a empresa

- Dado: a Home vazia do cenário 1.
- Quando: a pessoa toca em **Iniciar cadastro**.
- Então: a tela é Dados da empresa, etapa 1 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.

### Cenário 3 — Com cadastro salvo, a Home vazia não abre

- Dado: a mesma conta com uma linha em `registrations` para esse `user_id` e `truth_declared_at` preenchido.
- Quando: a pessoa autenticada abre o Confere.
- Então: a tela aberta é a Home com cadastro. A Home vazia, a checklist e **Iniciar cadastro** não são a tela aberta.
- E: a linha em `registrations` permanece a única desse `user_id`.

### Cenário 4 — Sem sessão, o estado autenticado não abre

- Dado: nenhum token guardado.
- Quando: a pessoa abre o Confere e tenta chegar à Home vazia ou a qualquer etapa do wizard.
- Então: a tela aberta é a de login. A Home vazia e o wizard não abrem. Nada fica gravado.

### Cenário 5 — Etapa empresa

- Dado: a pessoa na etapa Dados da empresa, etapa 1 de 6, sem cadastro gravado. As partes de empresa do agregado de exemplo estão preenchidas, com nome fantasia e site vazios.
- Quando: ela toca em **Continuar**.
- Então: a tela é Endereço da empresa, etapa 2 de 6. O cliente não chama `POST /v1/registrations`. Nada fica gravado.
- E: se `company.cnpj`, `company.legal_name`, `company.opening_date`, `company.email` ou `company.phone` está vazio, **Continuar** permanece na etapa 1 de 6 e a tela indica `Campo obrigatório.` nesse campo.
- E: com `company.cnpj` `123`, a tela indica `CNPJ inválido.` Com `company.email` `sem-arroba`, a tela indica `E-mail inválido.` Com `company.opening_date` `12-05-2014`, a tela indica `Data inválida.` Nesses três casos a etapa não muda e o `POST` não sai.

### Cenário 6 — CEP com retorno preenche o endereço

- Dado: a pessoa na etapa Endereço da empresa, etapa 2 de 6. A consulta de `01310100` tem retorno `street = Avenida Paulista`, `neighborhood = Bela Vista`, `city = São Paulo`, `uf = SP`.
- Quando: ela informa o CEP `01310100`.
- Então: o cliente chama `GET /v1/postal-codes/01310100` com `Authorization: Bearer` do token. Logradouro, bairro, cidade e UF da etapa passam a ser esses quatro valores. O complemento não é preenchido por essa resposta.
- E: ela pode alterar logradouro, bairro, cidade e UF antes de continuar. Nada fica gravado.

### Cenário 7 — CEP sem retorno deixa o endereço manual

- Dado: a pessoa na etapa 2 de 6. A consulta de `00000000` não tem retorno.
- Quando: ela informa o CEP `00000000`.
- Então: o cliente chama `GET /v1/postal-codes/00000000` e a resposta é **404**. A tela indica `CEP não encontrado.` e permanece na etapa 2 de 6.
- E: logradouro, bairro, cidade e UF continuam editáveis. Com esses campos, o CEP de 8 dígitos e a UF de 2 letras preenchidos, **Continuar** abre Representante legal, etapa 3 de 6. Nada fica gravado.
- E: com o CEP `123`, **Continuar** permanece na etapa 2 de 6 e a tela indica `CEP inválido.`

### Cenário 8 — Etapa representante

- Dado: a pessoa na etapa Representante legal, etapa 3 de 6, com as partes do representante do agregado de exemplo, inclusive a foto `image/jpeg` dentro do tamanho.
- Quando: ela toca em **Continuar**.
- Então: a tela é Dados bancários, etapa 4 de 6. O `POST` não sai. Nada fica gravado. A linha da foto ainda não existe em `files`.
- E: sem a parte da foto, **Continuar** permanece na etapa 3 de 6 e a tela indica `Arquivo obrigatório.`
- E: com CPF `123`, a tela indica `CPF inválido.` Com data `03/09/1986`, a tela indica `Data inválida.` Com nome, RG ou cargo vazio, a tela indica `Campo obrigatório.` A etapa não muda.
- E: foto `image/gif`, foto de 0 bytes ou foto com mais de 10.485.760 bytes não conta como foto anexada. As mensagens são, nesta ordem de casos, `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`
- E: a mesma etapa com a foto `application/pdf` dentro do tamanho avança para a etapa 4 de 6.

### Cenário 9 — Etapa banco

- Dado: a pessoa na etapa Dados bancários, etapa 4 de 6, com banco, agência, conta com dígito e tipo de conta `checking` (corrente). Tipo e chave PIX estão vazios.
- Quando: ela toca em **Continuar**.
- Então: a tela é Documentos obrigatórios, etapa 5 de 6. O `POST` não sai. Nada fica gravado.
- E: o mesmo avanço ocorre com tipo `savings` (poupança).
- E: com só `bank_account.pix_key_type` ou só `bank_account.pix_key`, a etapa não muda e a tela indica `Informe o tipo e a chave PIX, ou omita os dois.`
- E: com `bank_account.account_type` `corrente`, a tela indica `Valor inválido.` Com banco, agência, conta ou tipo vazio, a tela indica `Campo obrigatório.`

### Cenário 10 — Etapa documentos

- Dado: a pessoa na etapa Documentos obrigatórios, etapa 5 de 6, com os quatro arquivos do agregado de exemplo.
- Quando: ela toca em **Continuar**.
- Então: a tela é Revisão e envio, etapa 6 de 6. O `POST` não sai. Nada fica gravado. `files` e `registration_documents` não ganham linha.
- E: sem um dos quatro slots, a etapa não muda e a tela indica `Arquivo obrigatório.` no slot ausente.
- E: arquivo que não é PDF, JPG ou PNG, arquivo de 0 bytes ou arquivo acima de 10.485.760 bytes não conta como slot preenchido. As mensagens são `O arquivo deve ser PDF, JPG ou PNG.`, `Arquivo vazio.` e `O arquivo excede 10 MB.`

### Cenário 11 — Voltar não grava

- Dado: a pessoa na etapa 2 de 6, com a etapa 1 já válida no cliente e nada gravado.
- Quando: ela toca em **Voltar**.
- Então: a tela é Dados da empresa, etapa 1 de 6, com os dados que ela já tinha informado nessa etapa. Nada fica gravado.
- E: na etapa 1 de 6, **Voltar** abre a Home vazia do cenário 1. O `POST` não sai.

### Cenário 12 — Nada persiste antes da confirmação

- Dado: a conta sem cadastro e a consulta de `01310100` com o retorno do cenário 6.
- Quando: a pessoa percorre as etapas 1 a 5 com o agregado de exemplo, a etapa de endereço consulta o CEP, os cinco arquivos ficam escolhidos no cliente e a revisão abre, sem confirmar.
- Então: o cliente não chama `POST /v1/registrations` nem `POST /v1/registrations/me/email-sends`. Nada fica gravado.

### Cenário 13 — Revisão mostra as seções e a correção volta à revisão

- Dado: a pessoa na Revisão e envio, etapa 6 de 6, com o agregado de exemplo no cliente e nada gravado.
- Quando: a revisão está aberta e, em seguida, ela aciona **Editar** na empresa, altera `company.trade_name` para `Padaria Nova` e conclui a etapa válida.
- Então: a revisão mostra empresa, endereço, representante, banco e documentos com os dados do cliente. Depois do **Editar**, a tela volta à etapa 6 de 6 e o resumo da empresa mostra `Padaria Nova`.
- E: o `POST` não sai. Nada fica gravado.

### Cenário 14 — Sem declaração, confirmar não salva

- Dado: a revisão do cenário 13, com a declaração de veracidade desmarcada.
- Quando: a pessoa confirma o salvamento.
- Então: o cliente não chama `POST /v1/registrations`. A tela permanece na etapa 6 de 6. Nada fica gravado.

### Cenário 15 — Voltar ao painel não grava

- Dado: a revisão do cenário 13.
- Quando: a pessoa toca em **Voltar ao painel**.
- Então: a tela é a Home vazia do cenário 1. O `POST` não sai. Nada fica gravado.

### Cenário 16 — Seção incompleta na revisão não conclui

- Dado: a revisão do cenário 13. Pelo **Editar** da empresa, `company.legal_name` fica vazio.
- Quando: a pessoa tenta concluir essa etapa e confirma o salvamento.
- Então: a etapa da empresa indica `Campo obrigatório.` em `company.legal_name`. O `POST` não sai. A Home com cadastro não abre. Nada fica gravado.

### Cenário 17 — Confirmar com declaração abre a Home com cadastro

- Dado: a revisão do cenário 13 e a declaração de veracidade marcada. O agregado no cliente é o de exemplo.
- Quando: a pessoa confirma o salvamento.
- Então: o cliente chama `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e `truth_declared=true`. A resposta é **201**. A tela aberta é a Home com cadastro.
- E: a Home vazia não é a tela aberta. O cliente não chama `POST /v1/registrations/me/email-sends`. O cadastro fica gravado. `email_sends` permanece com zero linhas.

### Cenário 18 — Falha ao persistir permanece na revisão

- Dado: a revisão do cenário 17, com a declaração marcada.
- Quando: a pessoa confirma e a gravação desse `POST` não conclui.
- Então: a resposta é **500**, `error.code` é `persist_failed` e `error.message` é `Não foi possível salvar o cadastro.` `error.fields` está ausente.
- E: a tela permanece na Revisão e envio e mostra `Não foi possível salvar o cadastro.` A Home com cadastro não abre. Nada fica gravado.

### Cenário 19 — CNPJ ou CPF de outro cadastro não abre a Home com cadastro

- Dado: a revisão do cenário 17, em três arranjos separados. No primeiro, outro cadastro já tem `company.cnpj` `11222333000181` e um CPF diferente de `52998224725`. No segundo, outro cadastro já tem `legal_representative.cpf` `52998224725` e um CNPJ diferente de `11222333000181`. No terceiro, outro cadastro já tem esse CNPJ e esse CPF. Em cada arranjo, a conta `convidado@exemplo.com` não tem cadastro.
- Quando: ela marca a declaração e confirma nesse arranjo.
- Então: no primeiro, o `POST` responde **409**, `error.code` `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. No segundo, **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. No terceiro, **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`.
- E: em cada arranjo a Home com cadastro não abre, a tela mostra essa `error.message`, nada fica gravado para `convidado@exemplo.com` e o outro cadastro permanece como estava.

### Cenário 20 — Sessão perdida no meio do wizard

- Dado: a pessoa na etapa 4 de 6, com as etapas anteriores válidas no cliente e nada gravado. O token passa a ser tratado como sessão ausente.
- Quando: ela segue no wizard.
- Então: a tela aberta é a de login. Nada fica gravado.

### Cenário 21 — GET do cadastro quando não há cadastro

- Dado: a conta sem cadastro e o token dessa conta.
- Quando: `GET /v1/registrations/me` com `Authorization: Bearer` desse token.
- Então: **404**. `error.code` é `not_found`, `error.message` é `Cadastro não encontrado.`, e `error.fields` está ausente.
- E: nada fica gravado.

### Cenário 22 — GET do cadastro sem sessão

- Dado: a conta sem cadastro.
- Quando: `GET /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido.
- Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.
- E: nada fica gravado.

### Cenário 23 — GET do CEP com retorno

- Dado: o token da conta e a consulta de `01310100` com o retorno do cenário 6. A conta está sem cadastro.
- Quando: `GET /v1/postal-codes/01310100` com `Authorization: Bearer` desse token.
- Então: **200**. O JSON tem `postal_code` `01310100`, `street` `Avenida Paulista`, `neighborhood` `Bela Vista`, `city` `São Paulo` e `uf` `SP`. O corpo não traz complemento, senha, `password_hash` nem `storage_key`.
- E: nada fica gravado.
- E: num arranjo separado, em que essa conta já tem um cadastro gravado, o mesmo `GET` responde **200** com esses campos e essa linha de `registrations` permanece a mesma.

### Cenário 24 — GET do CEP sem retorno, path inválido ou sem sessão

- Dado: o token da conta. A consulta de `00000000` não tem retorno.
- Quando: `GET /v1/postal-codes/00000000` com `Authorization: Bearer`.
- Então: **404**, `error.code` `not_found`, `error.message` `CEP não encontrado.`, e `error.fields` ausente. Nada fica gravado.
- E: `GET /v1/postal-codes/01310-100` e `GET /v1/postal-codes/123`, com o mesmo Bearer, respondem **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `postal_code` com `message` `CEP inválido.`
- E: `GET /v1/postal-codes/01310100` sem `Authorization` responde **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente.

### Cenário 25 — POST grava o agregado de exemplo

- Dado: a conta sem cadastro, o token, e nenhum outro cadastro com esse CNPJ ou esse CPF.
- Quando: `POST /v1/registrations` com `Authorization: Bearer`, `Content-Type: multipart/form-data` e o agregado de exemplo.
- Então: **201**. O JSON é o objeto Cadastro: `id` UUID não vazio; `created_at` e `updated_at` coincidem, os dois em ISO-8601 com sufixo `Z`; `truth_declared_at` é um instante não vazio no mesmo formato; `email_send_status.state` `not_sent` e `email_send_status.last_sent_at` `null`.
- E: `company.cnpj` é `11222333000181`, `company.legal_name` é `Padaria Exemplo Ltda`, `company.trade_name` é `Padaria Exemplo`, `company.opening_date` é `2014-05-12`, `company.email` é `contato@padariaexemplo.com.br`, `company.phone` é `11987654321` e `company.website` é `https://padariaexemplo.com.br`.
- E: `address.postal_code` é `01310100`, `address.street` é `Avenida Paulista`, `address.neighborhood` é `Bela Vista`, `address.city` é `São Paulo`, `address.uf` é `SP` e `address.complement` é `Sala 12`.
- E: `legal_representative.full_name` é `Maria Souza`, `legal_representative.cpf` é `52998224725`, `legal_representative.rg` é `123456789 SSP/SP`, `legal_representative.birth_date` é `1986-09-03` e `legal_representative.role` é `Sócia-administradora`. `legal_representative.photo` traz `id` UUID, `mime_type` `image/jpeg`, `original_filename` `foto-3x4.jpg`, `size_bytes` igual ao arquivo enviado e `download_path` `/v1/files/{id}` desse `id`.
- E: `bank_account.bank_name` é `Banco do Brasil`, `bank_account.agency` é `1234-5`, `bank_account.account_number` é `123456-7`, `bank_account.account_type` é `checking`, `bank_account.pix_key_type` é `email` e `bank_account.pix_key` é `contato@padariaexemplo.com.br`.
- E: `documents` tem quatro itens, nesta ordem, `cnpj_card`, `company_address_proof`, `legal_rep_id` e `bank_proof`. Cada `file` traz `id` UUID, o `mime_type` e o `original_filename` do agregado de exemplo, `size_bytes` do arquivo enviado e `download_path` `/v1/files/{id}`.
- E: o corpo não traz senha, `password_hash`, `storage_key` nem id de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` ou `registration_documents`. O cadastro fica gravado. `users` não ganha linha.

### Cenário 26 — POST sem opcionais grava null

- Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo sem `company.trade_name`, sem `company.website`, sem `address.complement`, sem `bank_account.pix_key_type` e sem `bank_account.pix_key`.
- Quando: `POST /v1/registrations` com `truth_declared=true` e o restante do agregado de exemplo.
- Então: **201**. `company.trade_name`, `company.website`, `address.complement`, `bank_account.pix_key_type` e `bank_account.pix_key` são `null`. O cadastro fica gravado, com uma linha em `bank_accounts` e o par PIX nulo.
- E: num pedido separado, com a conta sem cadastro e essas cinco partes presentes e vazias, a resposta também é **201** e esses cinco valores são `null`.

### Cenário 27 — POST normaliza espaços e UF

- Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `company.legal_name` `  Padaria Exemplo Ltda  ` e `address.uf` `sp`.
- Quando: `POST /v1/registrations` com `truth_declared=true`.
- Então: **201**. `company.legal_name` é `Padaria Exemplo Ltda` e `address.uf` é `SP`. O cadastro fica gravado.
- E: num pedido separado, com a conta sem cadastro e `company.legal_name` só com espaços, a resposta é **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `company.legal_name` com `message` `Campo obrigatório.` Nada fica gravado.

### Cenário 28 — POST aceita foto PDF dentro do tamanho

- Dado: a conta sem cadastro e o token. A parte `legal_representative.photo` é `foto-3x4.pdf`, `application/pdf`, com 10.485.760 bytes. O restante é o agregado de exemplo.
- Quando: `POST /v1/registrations` com `truth_declared=true`.
- Então: **201**. `legal_representative.photo.mime_type` é `application/pdf`, `legal_representative.photo.original_filename` é `foto-3x4.pdf` e `legal_representative.photo.size_bytes` é `10485760`. O cadastro fica gravado.

### Cenário 29 — POST sem declaração não grava

- Dado: a conta sem cadastro e o token. O pedido é o agregado de exemplo com `truth_declared` `false`.
- Quando: `POST /v1/registrations`.
- Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `truth_declared` com `message` `A declaração de veracidade é obrigatória.`
- E: o mesmo status, o mesmo `error.code`, a mesma `error.message` e o mesmo campo ocorrem quando `truth_declared` está ausente e quando o valor é `yes`. Nada fica gravado.

### Cenário 30 — POST recusa campo inválido

- Dado: a conta sem cadastro e o token.
- Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `company.cnpj` vazio e `company.email` `sem-arroba`.
- Então: **400**, `validation_error`, `error.message` `Há campos inválidos.` `error.fields` inclui `company.cnpj` com `Campo obrigatório.` e `company.email` com `E-mail inválido.` Nada fica gravado.
- E: com o restante do agregado de exemplo válido, `company.cnpj` `123` responde **400** e `error.fields` inclui `company.cnpj` com `CNPJ inválido.` `legal_representative.cpf` `123` inclui `legal_representative.cpf` com `CPF inválido.` `address.postal_code` `123` inclui `address.postal_code` com `CEP inválido.` `company.opening_date` `12-05-2014` inclui `company.opening_date` com `Data inválida.` `address.uf` `SPP` inclui `address.uf` com `UF inválida.` `bank_account.account_type` `corrente` inclui `bank_account.account_type` com `Valor inválido.`
- E: em cada um desses pedidos a resposta não é **201** nem **409**, e nada fica gravado.

### Cenário 31 — POST recusa arquivo ausente, tipo, vazio ou acima de 10 MB

- Dado: a conta sem cadastro e o token. O restante do pedido é o agregado de exemplo com `truth_declared=true`.
- Quando: a parte `legal_representative.photo` não vai no pedido.
- Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `name` `legal_representative.photo` com `message` `Arquivo obrigatório.` Nada fica gravado.
- E: sem `documents.bank_proof`, `error.fields` inclui `documents.bank_proof` com `Arquivo obrigatório.`
- E: `documents.cnpj_card` com MIME `text/plain` inclui `documents.cnpj_card` com `O arquivo deve ser PDF, JPG ou PNG.`
- E: `documents.bank_proof` com 0 bytes inclui `documents.bank_proof` com `Arquivo vazio.`
- E: `documents.legal_rep_id` com 10.485.761 bytes inclui `documents.legal_rep_id` com `O arquivo excede 10 MB.`
- E: cada pedido responde **400** e nada fica gravado.

### Cenário 32 — POST recusa PIX pela metade e parte desconhecida

- Dado: a conta sem cadastro e o token.
- Quando: `POST /v1/registrations` com o agregado de exemplo, `truth_declared=true`, `bank_account.pix_key_type` `email` e sem `bank_account.pix_key`.
- Então: **400**, `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui a mensagem `Informe o tipo e a chave PIX, ou omita os dois.` Nada fica gravado.
- E: o agregado de exemplo válido mais uma parte `extra` responde **400**, `validation_error`, `error.message` `Há campos inválidos.`, sem **201**. Nada fica gravado.

### Cenário 33 — POST sem sessão

- Dado: a conta sem cadastro.
- Quando: `POST /v1/registrations` com o agregado de exemplo e sem `Authorization`, e de novo com `Authorization` inválido.
- Então: nos dois pedidos, **401**, `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **201**. Nada fica gravado.
- E: o mesmo **401** ocorre quando a conta já tem cadastro e o pedido vai sem `Authorization`. A resposta não é **409**. A linha existente permanece a única.

### Cenário 34 — Segundo POST do mesmo usuário não cria outra linha

- Dado: a conta com o cadastro gravado do cenário 25.
- Quando: `POST /v1/registrations` com `Authorization: Bearer` e o agregado de exemplo.
- Então: **409**, `error.code` `registration_exists`, `error.message` `Este usuário já possui um cadastro.`, e `error.fields` ausente.
- E: o mesmo **409**, e não **400**, ocorre quando o corpo é `{}` ou quando `company.cnpj` é `123`. `registrations` continua com uma linha para esse `user_id`. Filhos, `files` e `email_sends` permanecem como estavam. `users` não ganha linha.

### Cenário 35 — POST com CNPJ ou CPF de outro cadastro

- Dado: a conta `convidado@exemplo.com` sem cadastro. Outro usuário já tem cadastro com `company.cnpj` `11222333000181` e CPF diferente de `52998224725`.
- Quando: `POST /v1/registrations` com o token de `convidado@exemplo.com` e o agregado de exemplo.
- Então: **409**, `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `company.cnpj`. Nada fica gravado para `convidado@exemplo.com`. O outro cadastro permanece.
- E: num arranjo separado, em que o outro cadastro tem o CPF `52998224725` e um CNPJ diferente, a resposta é **409** `cpf_conflict`, `error.message` `Este CPF já está vinculado a outro cadastro.`, e `error.fields` inclui `name` `legal_representative.cpf`. Nada fica gravado para `convidado@exemplo.com`.
- E: num arranjo separado, em que o CNPJ e o CPF do agregado já estão no outro cadastro, a resposta é **409** `identifier_conflict`, `error.message` `CNPJ e CPF já estão vinculados a outro cadastro.`, e `error.fields` inclui `company.cnpj` e `legal_representative.cpf`. O pedido devolve um único **409**. Nada fica gravado para `convidado@exemplo.com`.

### Cenário 36 — POST que não conclui a gravação

- Dado: a conta sem cadastro, o token e o agregado de exemplo válido.
- Quando: `POST /v1/registrations` com `truth_declared=true` e a gravação não conclui.
- Então: **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`, e `error.fields` ausente.
- E: nada fica gravado. Não há linha parcial em `registrations`, nos filhos nem em `files`.

## Definição de pronto

Os trinta e seis cenários passaram: a Home vazia e o wizard no Next.js, e `GET /v1/registrations/me` no estado sem cadastro, `GET /v1/postal-codes/{postal_code}` e `POST /v1/registrations` no NestJS, sobre o schema da v1 já aplicado. Nenhum item de fora de escopo foi implementado.
