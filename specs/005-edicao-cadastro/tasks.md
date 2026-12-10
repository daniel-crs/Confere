# Tasks 005 — Implementar a edição do cadastro

- Spec: specs/005-edicao-cadastro/spec.md
- Plano: specs/005-edicao-cadastro/plan.md

A ordem é o schema de atualização, a substituição persistida, o `PUT` no controller, a Home/wizard no Next, a prova HTTP, a prova de tela e a limpeza. Cada item é uma entrega da seção Ordem do plano. Nenhum item está feito.

## T1

- Id: T1
- Entrega: Gravar o schema/modo de atualização (textos do `POST`, arquivos opcionais, `truth_declared=true`) sem mudar a obrigatoriedade dos arquivos no `POST`.
- Pronto quando: o schema usado pelo `PUT` aceita os cinco arquivos omitidos e rejeita `truth_declared` diferente de `true` com `error.fields` em `truth_declared` e `A declaração de veracidade é obrigatória.`; o `POST` continua exigindo os cinco arquivos. Cobre a parte de validação dos Cenários 4 e 9 da spec (mensagens e campos), que este código prepara.

Cenário 4 — Declaração ausente não persiste a edição (parte validação)

> - E: no `PUT`, a resposta é **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `truth_declared` com `A declaração de veracidade é obrigatória.`

Cenário 9 — PUT inválido não substitui o salvo (parte validação)

> - Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `company.legal_name` com `Campo obrigatório.`

- Fora deste item: a Ordem 2 (persistência/`updateOwn`), a Ordem 3 (rota `PUT` no controller), a Ordem 4 (Home/wizard), a Ordem 5 (prova HTTP completa), a Ordem 6 (navegador) e a Ordem 7 (e2e e `DROP DATABASE`). Tornar arquivos opcionais no `POST`. Persistir update. Expor a rota. Controles de Excluir ou Enviar. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `back-end/src/postal-code/`, `back-end/src/main.ts`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T2

- Id: T2
- Entrega: Gravar a substituição persistida do agregado (`updateOwn` / writer / repository / `FileStore`: textos, timestamps, troca de arquivo, preservação de `email_sends` e `created_at`).
- Pronto quando: os Cenários 5, 6 e 11 da spec, no que diz respeito à persistência que este código cumpre. Textos substituídos; arquivo omitido permanece; arquivo enviado gera novo `files.id` e o antigo deixa de ser baixável; `created_at` permanece; `email_sends` intacto; falha do writer não deixa estado parcial.

Cenário 5 — Arquivo omitido permanece; arquivo enviado substitui

> - Dado: a conta com o cadastro de exemplo e o token. O `documents[0]` é o Cartão CNPJ do exemplo (`id` `11111111-2222-4333-8444-555555555552`, `original_filename` `cartao-cnpj.pdf`).
> - Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, textos válidos do agregado, `truth_declared=true`, parte `documents.cnpj_card` com um PDF válido novo (`cartao-cnpj-atualizado.pdf`, entre 1 e 10.485.760 bytes), e sem as partes `legal_representative.photo`, `documents.company_address_proof`, `documents.legal_rep_id` e `documents.bank_proof`.
> - Então: **200**. Em `documents`, o item `cnpj_card` tem novo `file.id` (diferente de `11111111-2222-4333-8444-555555555552`), `original_filename` `cartao-cnpj-atualizado.pdf` e `download_path` `/v1/files/{novo_id}`.
> - E: foto e os outros três documentos mantêm os `files.id` do exemplo.
> - E: `GET /v1/files/11111111-2222-4333-8444-555555555552` com o mesmo token responde **404**, `error.code` `not_found`, `error.message` `Arquivo não encontrado.`

Cenário 6 — Histórico de envios permanece após edição

> - Dado: a conta com o cadastro de exemplo, com a linha de envio do Dado comum, e o token.
> - Quando: `PUT /v1/registrations/me` válido com `truth_declared=true` (textos do exemplo, arquivos omitidos).
> - Então: **200**. `email_send_status.state` é `sent` e `email_send_status.last_sent_at` é `2026-11-21T15:30:00Z`.
> - E: `GET /v1/registrations/me/email-sends` responde **200** com o mesmo envio (`sent_at` `2026-11-21T15:30:00Z`, `recipient` `equipe@zello.example`). Nenhuma linha de `email_sends` foi removida.

Cenário 11 — Falha ao persistir não substitui o salvo

> - Dado: a conta com o cadastro de exemplo e o token. A gravação do `PUT` falha depois da validação (persistência não conclui).
> - Quando: `PUT /v1/registrations/me` com corpo válido e `truth_declared=true`.
> - Então: **500**, `error.code` `persist_failed`, `error.message` `Não foi possível salvar o cadastro.`
> - E: o cadastro salvo, os arquivos e o histórico permanecem os de antes da chamada. Não há estado parcial visível no `GET /v1/registrations/me`.

- Fora deste item: a Ordem 1 (reescrever o schema além do já entregue), a Ordem 3 (expor a rota se ainda não acoplada), a Ordem 4 (Home/wizard), a Ordem 5 (montar `confere_edicao_prova` e a suíte e2e completa), a Ordem 6 e a Ordem 7. Apagar `email_sends`. Mudar o contrato do `POST`/`GET`. Controles de Excluir ou Enviar. Migration, ORM. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `front-end/`, `docker-compose.yml` e `.env.example`.

## T3

- Id: T3
- Entrega: Expor `PUT /v1/registrations/me` no controller com a ordem de status **401** → **404** → **400** → **409** → **500** / **200**.
- Pronto quando: os Cenários 7, 8, 9, 10 e a parte HTTP do 4 da spec, que este endpoint cumpre. Sem sessão **401**; sem cadastro **404** antes do corpo; validação **400** sem substituir; CNPJ/CPF próprio **200** e de outro **409**; writer falho **500**.

Cenário 4 — Declaração ausente não persiste a edição (parte HTTP)

> - E: no `PUT`, a resposta é **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `truth_declared` com `A declaração de veracidade é obrigatória.`
> - E: o cadastro salvo permanece o de exemplo; `updated_at` e `truth_declared_at` não avançam para este pedido.

Cenário 7 — PUT sem sessão

> - Dado: a conta com o cadastro de exemplo.
> - Quando: `PUT /v1/registrations/me` sem `Authorization`, e de novo com `Authorization` inválido, ambos com corpo válido e `truth_declared=true`.
> - Então: nos dois pedidos, **401**, `error.code` `unauthenticated`, `error.message` `Sessão ausente ou expirada.`, e `error.fields` ausente. Não há **200**.
> - E: o cadastro de exemplo permanece inalterado.

Cenário 8 — PUT sem cadastro

> - Dado: a conta sem linha em `registrations` e o token dessa conta.
> - Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, corpo válido e `truth_declared=true`.
> - Então: **404**, `error.code` `not_found`, `error.message` `Cadastro não encontrado.`, e `error.fields` ausente. Não nasce cadastro por este `PUT`.

Cenário 9 — PUT inválido não substitui o salvo

> - Dado: a conta com o cadastro de exemplo e o token. `company.legal_name` salvo é `Padaria Exemplo Ltda`.
> - Quando: `PUT /v1/registrations/me` com `Authorization: Bearer`, `truth_declared=true`, `company.legal_name` vazio (ou omitido) e o restante do agregado válido; arquivos omitidos.
> - Então: **400**, `error.code` `validation_error`, `error.message` `Há campos inválidos.`, e `error.fields` inclui `company.legal_name` com `Campo obrigatório.`
> - E: `GET /v1/registrations/me` continua **200** com `company.legal_name` `Padaria Exemplo Ltda`. `updated_at` e `truth_declared_at` não avançam para este pedido.

Cenário 10 — CNPJ ou CPF deste cadastro são válidos; de outro cadastro conflita

> - Dado: a conta com o cadastro de exemplo (CNPJ `11222333000181`, CPF `52998224725`) e o token. Outra conta tem cadastro com CNPJ `33444555000199`.
> - Quando: `PUT /v1/registrations/me` válido reenviando o próprio CNPJ `11222333000181` e o próprio CPF `52998224725`, arquivos omitidos, `truth_declared=true`.
> - Então: **200**. O salvo é substituído com esses identificadores; não há **409**.
> - E: no mesmo arranjo de contas, um `PUT` com `company.cnpj` `33444555000199` (do outro cadastro), restante válido e `truth_declared=true`, responde **409**, `error.code` `cnpj_conflict`, `error.message` `Este CNPJ já está vinculado a outro cadastro.`, e `error.fields` aponta `company.cnpj`. O cadastro de `convidado@exemplo.com` permanece com CNPJ `11222333000181`.

- Fora deste item: a Ordem 4 (Home/wizard), a Ordem 5 (criar banco de prova e suíte e2e se ainda não existir arquivo de teste), a Ordem 6 e a Ordem 7. Reusar `RegistrationExistsGuard` do `POST` no `PUT`. Afrouxar o `POST`. Controles de Excluir ou Enviar. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `front-end/` além do necessário para nada, `docker-compose.yml` e `.env.example`.

## T4

- Id: T4
- Entrega: Acrescentar **Atualizar dados** e **Editar** por seção na Home, pré-preencher `/cadastro` e confirmar com `PUT` (sair sem confirmar e declaração ausente não chamam a API).
- Pronto quando: os Cenários 1, 2, 3, 4 (parte UI) e 12 da spec, que este código de tela cumpre.

Cenário 1 — Atualização completa substitui o salvo após nova declaração

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Atualizar dados**, percorre o preenchimento alterando `company.legal_name` para `Padaria Exemplo Atualizada Ltda`, chega à revisão, marca a declaração e confirma.
> - Então: o cliente chama `PUT /v1/registrations/me` com `Authorization: Bearer`, `multipart/form-data` e `truth_declared=true`. A resposta é **200**.
> - E: o JSON tem `company.legal_name` `Padaria Exemplo Atualizada Ltda`; `updated_at` e `truth_declared_at` são o instante deste `PUT` (ISO-8601 com sufixo `Z`); `created_at` continua o da primeira gravação.
> - E: a tela aberta é a Home com cadastro refletindo a razão atualizada.

Cenário 2 — Edição por seção substitui o salvo após nova declaração

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Editar** na seção empresa, altera `company.phone` para `11999998888`, segue para a revisão (com o restante do agregado já conhecido), marca a declaração e confirma.
> - Então: o cliente chama `PUT /v1/registrations/me` com o agregado reunido e `truth_declared=true`. A resposta é **200** com `company.phone` `11999998888`.
> - E: as demais seções do **200** continuam as do cadastro de exemplo (salvo normalização já do contrato). A tela aberta é a Home com cadastro.

Cenário 3 — Sair sem confirmar não chama a API

> - Dado: a conta com o cadastro de exemplo e o token. Na Home com cadastro. A pessoa abriu **Atualizar dados** ou **Editar** seção e alterou dados no cliente.
> - Quando: ela sai do fluxo sem confirmar na revisão (por exemplo **Voltar ao painel**).
> - Então: nenhum `PUT /v1/registrations/me` é enviado.
> - E: `GET /v1/registrations/me` continua **200** com os dados do cadastro de exemplo inalterados. A tela aberta é a Home com cadastro anterior.

Cenário 4 — Declaração ausente não persiste a edição (parte UI)

> - Dado: a conta com o cadastro de exemplo e o token. A pessoa está na revisão de uma edição/atualização com campos válidos e a declaração desmarcada.
> - Quando: ela tenta confirmar sem marcar a declaração
> - Então: na tela, a confirmação não conclui o salvamento enquanto a declaração não estiver marcada.

Cenário 12 — Sem sessão na Home, a edição não aplica

> - Dado: a conta com o cadastro de exemplo e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro para acionar **Atualizar dados** ou **Editar**.
> - Então: a tela aberta é a de login. A edição não aplica; nenhum `PUT /v1/registrations/me` é enviado.

- Fora deste item: a Ordem 5 (prova HTTP), a Ordem 6 (executar a suíte de navegador formal), a Ordem 7. Confirmar edição com `POST`. Controles de **Excluir tudo** ou **Enviar por e-mail**. Redesenhar o primeiro cadastro. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/` além da fronteira, `db/migrations/001-tabelas-v1.sql`, `docs/`, `back-end/src/auth/`, `back-end/src/session/`, `docker-compose.yml` e `.env.example`.

## T5

- Id: T5
- Entrega: Criar `confere_edicao_prova` vazio, aplicar `db/migrations/001-tabelas-v1.sql` e executar os cenários HTTP 4 (parte API), 5 a 11 no Supertest.
- Pronto quando: a Ordem 5 e a Prova HTTP do plano para os cenários 4 (API), 5, 6, 7, 8, 9, 10 e 11. O banco `confere_edicao_prova` existe com o DDL da 001; a suíte e2e de edição passou sem afrouxar o contrato.

Cenários cobertos (copiados na Prova do plano / spec): 4 (HTTP), 5, 6, 7, 8, 9, 10, 11.

- Fora deste item: a Ordem 6 (navegador), a Ordem 7 (`DROP` final e regressão ampla se já coberta só no T7). Alterar rotas ou schema para fazer o teste passar afrouxando mensagem/status. Controles de Excluir ou Enviar. Migration nova. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `docs/`, `front-end/` para mascarar falha HTTP, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T6

- Id: T6
- Entrega: Subir esse Nest na porta 3000 e o Next na porta 3001, e executar os cenários de tela 1 a 4 (parte UI) e 12 no navegador.
- Pronto quando: a Ordem 6 e a Prova de tela do plano para os cenários 1, 2, 3, 4 (UI) e 12.

Cenário 1 — Atualização completa substitui o salvo após nova declaração

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Atualizar dados**, percorre o preenchimento alterando `company.legal_name` para `Padaria Exemplo Atualizada Ltda`, chega à revisão, marca a declaração e confirma.
> - Então: o cliente chama `PUT /v1/registrations/me` com `Authorization: Bearer`, `multipart/form-data` e `truth_declared=true`. A resposta é **200**.
> - E: o JSON tem `company.legal_name` `Padaria Exemplo Atualizada Ltda`; `updated_at` e `truth_declared_at` são o instante deste `PUT` (ISO-8601 com sufixo `Z`); `created_at` continua o da primeira gravação.
> - E: a tela aberta é a Home com cadastro refletindo a razão atualizada.

Cenário 2 — Edição por seção substitui o salvo após nova declaração

> - Dado: a conta com o cadastro de exemplo, com envio, e o token. Na Home com cadastro.
> - Quando: a pessoa toca em **Editar** na seção empresa, altera `company.phone` para `11999998888`, segue para a revisão (com o restante do agregado já conhecido), marca a declaração e confirma.
> - Então: o cliente chama `PUT /v1/registrations/me` com o agregado reunido e `truth_declared=true`. A resposta é **200** com `company.phone` `11999998888`.
> - E: as demais seções do **200** continuam as do cadastro de exemplo (salvo normalização já do contrato). A tela aberta é a Home com cadastro.

Cenário 3 — Sair sem confirmar não chama a API

> - Dado: a conta com o cadastro de exemplo e o token. Na Home com cadastro. A pessoa abriu **Atualizar dados** ou **Editar** seção e alterou dados no cliente.
> - Quando: ela sai do fluxo sem confirmar na revisão (por exemplo **Voltar ao painel**).
> - Então: nenhum `PUT /v1/registrations/me` é enviado.
> - E: `GET /v1/registrations/me` continua **200** com os dados do cadastro de exemplo inalterados. A tela aberta é a Home com cadastro anterior.

Cenário 4 — Declaração ausente não persiste a edição (parte UI)

> - Então: na tela, a confirmação não conclui o salvamento enquanto a declaração não estiver marcada.

Cenário 12 — Sem sessão na Home, a edição não aplica

> - Dado: a conta com o cadastro de exemplo e nenhum token guardado.
> - Quando: a pessoa abre o Confere e tenta chegar à Home com cadastro para acionar **Atualizar dados** ou **Editar**.
> - Então: a tela aberta é a de login. A edição não aplica; nenhum `PUT /v1/registrations/me` é enviado.

- Fora deste item: os cenários HTTP 5 a 11 no Supertest e reescrever a Home ou as rotas para afrouxar o contrato. A Ordem 7. Nest e Next os dois na porta 3000. Controles de Excluir ou Enviar. Alterar a spec, o plano, `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `db/migrations/001-tabelas-v1.sql`, `docs/`, `docker-compose.yml` e `.env.example`. Se um cenário falha, o chat para e relata.

## T7

- Id: T7
- Entrega: Rodar de novo o e2e já existente de login, o de cadastro da 003 e o de consulta da 004 que esta entrega não deve quebrar, e apagar `confere_edicao_prova`.
- Pronto quando: a Ordem 7 e o fecho da Prova do plano. O e2e de login em `back-end/test/auth-login.e2e-spec.ts`, o de cadastro da 003 em `back-end/test/registration.e2e-spec.ts` e o de consulta da 004 em `back-end/test/registration-consulta.e2e-spec.ts` rodaram de novo, sem edição desses arquivos para afrouxar contrato. `confere_edicao_prova` foi apagado com `DROP DATABASE`, depois de as sessões nesse banco terem fechado.
- Fora deste item: os cenários 1 a 12 desta spec. Corrigir as rotas Nest, a Home, o login, o cadastro da 003 ou a consulta da 004. Editar esses e2e, a spec, o plano ou `db/migrations/001-tabelas-v1.sql` para passar. Login novo, criação de conta, recuperação de senha, logout e renovação de token. Schema, migration, ORM, `DELETE`, `POST .../email-sends`, controles de Excluir / Enviar. Alterar `specs/003-primeiro-cadastro/`, `specs/004-consulta-cadastro-salvo/`, `specs/001-tabelas-v1/`, `specs/002-login-convidado/`, `docs/`, `back-end/src/main.ts`, `docker-compose.yml` e `.env.example`. Se o e2e falha, o chat para e relata.

## Verificação final

Chat separado. Executa os doze cenários da spec e não corrige nada nesse turno.

Pronto quando, definição de pronto da spec, copiada:

> Os doze cenários passaram: **Atualizar dados** e **Editar** por seção no Next.js até a revisão com declaração, e `PUT /v1/registrations/me` no NestJS (**200**/**400**/**401**/**404**/**409**/**500**). Nenhum item de fora de escopo foi implementado.

Esse turno não corrige código, spec, plano nem documentos.
