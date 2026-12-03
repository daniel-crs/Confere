# Documentação dos endpoints — Confere v1

Fonte de escopo: [docs/documento-requisitos.md](documento-requisitos.md) (R01–R08) e [docs/modelo-banco.md](modelo-banco.md)  
Contexto de fluxos (não define o contrato HTTP): [docs/mapeamento-fluxos-prototipo.md](mapeamento-fluxos-prototipo.md)  
Tarefa: [Documentação dos endpoints](https://app.clickup.com/t/86e42mf4p)

Este documento é o **contrato HTTP** da v1: método, caminho, quem chama, entrada, sucesso, erros e a regra de negócio correspondente. Não define stack, ORM, provedor de CEP nem layout.

## Decisões fixadas

| Decisão | Escolha |
| --- | --- |
| Base | `$BASE_URL/v1` |
| Formato | JSON `application/json` em `snake_case`, com os nomes de coluna do modelo |
| Datas | `YYYY-MM-DD` |
| Instantes | ISO-8601 em UTC, com sufixo `Z` |
| Autenticação | `Authorization: Bearer $TOKEN` devolvido no login |
| Credencial ruim | **401**, com a mesma mensagem se a conta não existe ou a senha está errada |
| Sessão ausente ou expirada | **401** |
| O que cada rota é | Uma ação do usuário. O preenchimento em etapas fica no cliente |
| Salvar e editar | Um `POST` cria; um `PUT` conclui tanto a edição de uma seção quanto a atualização completa. Os dois exigem `truth_declared=true` |
| Arquivos | Foto 3×4 e os 4 documentos entram no mesmo `multipart/form-data` do criar e do atualizar |
| `PUT` e arquivo omitido | Mantém o arquivo já salvo daquele slot |
| `PUT` e arquivo enviado | Substitui só aquele slot |
| Falha no meio do salvar, atualizar, apagar ou enviar | **500**; o cadastro anterior permanece como estava e nenhum envio novo é registrado |
| Confirmação de exclusão | Passo da interface. A API apaga quando `DELETE` é chamado |
| CEP | `GET /v1/postal-codes/{postal_code}`. O provedor externo fica fora do contrato |
| CEP sem retorno | **404**; o cliente preenche logradouro, bairro, cidade e UF na mão |
| O que não sai na resposta | `password_hash`, senha em claro e `storage_key` |
| Checklist dos 4 documentos | Orientação de interface no estado sem cadastro. Não é recurso HTTP |

> **Inferido.** O requisito fala em sessão e não fixa cabeçalho, formato do token, envelope de erro nem o agrupamento JSON. Essas escolhas estão marcadas na seção [Premissas inferidas](#premissas-inferidas) e valem como contrato até a implementação as substituir.

## Visão geral

A pessoa convidada autentica com e-mail e senha, consulta o CEP enquanto preenche o endereço no cliente e só então envia o cadastro inteiro. Depois disso visualiza o agregado, baixa foto e documentos, substitui o cadastro salvo, apaga o agregado ou pede o envio à equipe Zello.

| Método | Caminho | Regra | Quem chama |
| --- | --- | --- | --- |
| `POST` | `/v1/auth/login` | R01 | Usuário convidado, sem sessão |
| `GET` | `/v1/registrations/me` | R02, R05 | Usuário autenticado |
| `GET` | `/v1/postal-codes/{postal_code}` | R03 | Usuário autenticado |
| `POST` | `/v1/registrations` | R04 | Usuário autenticado sem cadastro |
| `PUT` | `/v1/registrations/me` | R06 | Usuário autenticado com cadastro |
| `DELETE` | `/v1/registrations/me` | R07 | Usuário autenticado com cadastro |
| `GET` | `/v1/files/{id}` | R05 | Usuário autenticado, dono do arquivo |
| `GET` | `/v1/registrations/me/email-sends` | R05, R08 | Usuário autenticado com cadastro |
| `POST` | `/v1/registrations/me/email-sends` | R08 | Usuário autenticado com cadastro |

Convenções gerais:

- Texto com espaços nas pontas é gravado sem esses espaços. Obrigatório que fica vazio depois disso responde **400**.
- CNPJ, CPF e CEP podem chegar com ou sem pontuação. A API grava só os dígitos e a resposta devolve só os dígitos.
- CNPJ (14 dígitos) e CPF (11 dígitos) passam pela validação de formato, inclusive dígitos verificadores.
- UF tem 2 letras e é gravada em maiúsculas.
- Lista de envios volta inteira, da mais recente para a mais antiga. A v1 não usa paginação nem publica rate limit.
- Campo ou parte que este documento não lista responde **400**.

## Autenticação

O login bem-sucedido devolve um token opaco. O cliente o reenvia em toda rota autenticada:

```http
Authorization: Bearer $TOKEN
```

Não há, neste contrato, criação de conta, recuperação de senha, renovação de token nem logout. O tempo de vida do token não está no requisito: quando a sessão falta ou a implementação a considera expirada, a resposta é **401** com `error.code = unauthenticated`.

O token não é um segredo de documentação. Nos exemplos, `$TOKEN` representa o valor recebido em `POST /v1/auth/login`.

## Endpoints

### POST /v1/auth/login

**Resumo:** Autentica a conta convidada e informa se já existe cadastro salvo.

**Descrição:** Libera o acesso autenticado. `has_registration` diz à Home se abre o estado vazio (R02) ou o cadastro salvo (R05). A conta já existe por convite; esta rota não cria usuário.

**Quem chama:** Usuário convidado, sem sessão.

**Regra:** R01.

**Autenticação:** Nenhuma.

#### Corpo da requisição

`Content-Type: application/json`

```json
{
  "email": "convidado@exemplo.com",
  "password": "senha-exemplo"
}
```

| Campo | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `email` | string | Sim | E-mail da conta convidada. Formato de e-mail válido. |
| `password` | string | Sim | Senha em claro. A API compara com `password_hash` e não devolve a senha. |

#### Respostas

**200 OK**

```json
{
  "token": "8f3c1a0e6b2d4c9a9e7f1b0d5a6c8e2f",
  "has_registration": false
}
```

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `token` | string | Credencial opaca da sessão. Vai no cabeçalho `Authorization`. |
| `has_registration` | boolean | `true` quando já existe linha em `registrations` para esse usuário. |

**400 Bad Request** — e-mail ausente, senha ausente ou e-mail em formato inválido.

**401 Unauthorized** — e-mail e senha preenchidos, e a credencial não autentica. A mensagem é a mesma quando a conta não existe e quando a senha está errada.

#### Exemplo de requisição

```bash
curl -X POST "$BASE_URL/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email": "convidado@exemplo.com", "password": "senha-exemplo"}'
```

#### Exemplo de resposta

```json
{
  "token": "8f3c1a0e6b2d4c9a9e7f1b0d5a6c8e2f",
  "has_registration": true
}
```

---

### GET /v1/registrations/me

**Resumo:** Devolve o cadastro salvo do usuário autenticado.

**Descrição:** Leitura do agregado persistido na última confirmação: empresa, endereço, representante, banco, quatro documentos (metadados e caminho de download), `truth_declared_at` e o status de envio derivado de `email_sends`. Não altera dados.

**Quem chama:** Usuário autenticado. Com cadastro, é a visualização (R05). Sem cadastro, o **404** é o estado vazio da Home (R02); a checklist dos 4 documentos não tem rota própria.

**Regra:** R02 e R05.

**Autenticação:** Obrigatória.

#### Respostas

**200 OK** — objeto [Cadastro](#cadastro). Exemplo com um envio já registrado:

```json
{
  "id": "8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f",
  "truth_declared_at": "2026-12-02T17:40:00Z",
  "created_at": "2026-11-20T13:00:00Z",
  "updated_at": "2026-12-02T17:40:00Z",
  "email_send_status": {
    "state": "sent",
    "last_sent_at": "2026-11-21T15:30:00Z"
  },
  "company": {
    "cnpj": "11222333000181",
    "legal_name": "Padaria Exemplo Ltda",
    "trade_name": "Padaria Exemplo",
    "opening_date": "2014-05-12",
    "email": "contato@padariaexemplo.com.br",
    "phone": "11987654321",
    "website": "https://padariaexemplo.com.br"
  },
  "address": {
    "postal_code": "01310100",
    "street": "Avenida Paulista",
    "neighborhood": "Bela Vista",
    "city": "São Paulo",
    "uf": "SP",
    "complement": "Sala 12"
  },
  "legal_representative": {
    "full_name": "Maria Souza",
    "cpf": "52998224725",
    "rg": "123456789 SSP/SP",
    "birth_date": "1986-09-03",
    "role": "Sócia-administradora",
    "photo": {
      "id": "11111111-2222-4333-8444-555555555551",
      "mime_type": "image/jpeg",
      "size_bytes": 245760,
      "original_filename": "foto-3x4.jpg",
      "download_path": "/v1/files/11111111-2222-4333-8444-555555555551",
      "created_at": "2026-11-20T13:00:00Z"
    }
  },
  "bank_account": {
    "bank_name": "Banco do Brasil",
    "agency": "1234-5",
    "account_number": "123456-7",
    "account_type": "checking",
    "pix_key_type": "email",
    "pix_key": "contato@padariaexemplo.com.br"
  },
  "documents": [
    {
      "document_type": "cnpj_card",
      "file": {
        "id": "11111111-2222-4333-8444-555555555552",
        "mime_type": "application/pdf",
        "size_bytes": 184320,
        "original_filename": "cartao-cnpj.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555552",
        "created_at": "2026-11-20T13:00:00Z"
      }
    },
    {
      "document_type": "company_address_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555553",
        "mime_type": "application/pdf",
        "size_bytes": 204800,
        "original_filename": "comprovante-endereco.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555553",
        "created_at": "2026-11-20T13:00:00Z"
      }
    },
    {
      "document_type": "legal_rep_id",
      "file": {
        "id": "11111111-2222-4333-8444-555555555554",
        "mime_type": "image/png",
        "size_bytes": 512000,
        "original_filename": "identidade.png",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555554",
        "created_at": "2026-11-20T13:00:00Z"
      }
    },
    {
      "document_type": "bank_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555555",
        "mime_type": "image/jpeg",
        "size_bytes": 307200,
        "original_filename": "comprovante-bancario.jpg",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555555",
        "created_at": "2026-11-20T13:00:00Z"
      }
    }
  ]
}
```

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — o usuário não tem cadastro. Corpo com `error.code = not_found`.

#### Exemplo de requisição

```bash
curl -X GET "$BASE_URL/v1/registrations/me" \
  -H "Authorization: Bearer $TOKEN"
```

#### Exemplo de resposta

O **200** é o JSON da seção Respostas. O **404** do estado sem cadastro:

```json
{
  "error": {
    "code": "not_found",
    "message": "Cadastro não encontrado."
  }
}
```

---

### GET /v1/postal-codes/{postal_code}

**Resumo:** Consulta logradouro, bairro, cidade e UF a partir do CEP.

**Descrição:** Apoio da etapa de endereço (R03). Não grava o cadastro. Quando não há retorno, o cliente segue com preenchimento manual. Qual falha do provedor externo entra no **404**; o nome do provedor não aparece no contrato.

**Quem chama:** Usuário autenticado, com ou sem cadastro salvo.

**Regra:** R03.

**Autenticação:** Obrigatória.

#### Parâmetros de path

| Nome | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `postal_code` | string | Sim | Exatamente 8 dígitos, sem hífen. Exemplo: `01310100`. |

#### Respostas

**200 OK**

```json
{
  "postal_code": "01310100",
  "street": "Avenida Paulista",
  "neighborhood": "Bela Vista",
  "city": "São Paulo",
  "uf": "SP"
}
```

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `postal_code` | string | CEP com 8 dígitos. |
| `street` | string | Logradouro. Coluna `company_addresses.street`. |
| `neighborhood` | string | Bairro. |
| `city` | string | Cidade. |
| `uf` | string | Sigla da UF, 2 letras maiúsculas. |

O complemento não vem nesta resposta.

**400 Bad Request** — o path não tem exatamente 8 dígitos. Exemplo: `01310-100` ou `123`.

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — CEP bem formado sem retorno, inclusive quando o provedor externo falha. O cliente preenche o endereço na mão.

#### Exemplo de requisição

```bash
curl -X GET "$BASE_URL/v1/postal-codes/01310100" \
  -H "Authorization: Bearer $TOKEN"
```

#### Exemplo de resposta

```json
{
  "postal_code": "01310100",
  "street": "Avenida Paulista",
  "neighborhood": "Bela Vista",
  "city": "São Paulo",
  "uf": "SP"
}
```

---

### POST /v1/registrations

**Resumo:** Persiste o cadastro completo depois da revisão, com a declaração de veracidade.

**Descrição:** Nasce o agregado (empresa, endereço, representante, banco, foto 3×4 e os 4 documentos) e `truth_declared_at`. O wizard, a ida e volta entre etapas e a revisão acontecem no cliente: nada é gravado antes deste `POST`. Sucesso responde **201** com o agregado. Falha ao persistir responde **500** e não deixa cadastro parcial.

**Quem chama:** Usuário autenticado que ainda não tem cadastro.

**Regra:** R04. Os campos e os arquivos obedecem a R03.

**Autenticação:** Obrigatória.

#### Corpo da requisição

`Content-Type: multipart/form-data`

Partes de texto usam o nome da coluna, com prefixo da seção. Partes de arquivo usam o nome do slot. `truth_declared` precisa ser a string `true`.

| Parte | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `company.cnpj` | string | Sim | CNPJ, 14 dígitos após normalizar. Único entre cadastros. |
| `company.legal_name` | string | Sim | Razão social. |
| `company.trade_name` | string | Não | Nome fantasia. Ausente ou vazio grava `null`. |
| `company.opening_date` | date | Sim | Data de abertura, `YYYY-MM-DD`. |
| `company.email` | string | Sim | E-mail da empresa, formato válido. |
| `company.phone` | string | Sim | Telefone, texto livre não vazio. |
| `company.website` | string | Não | Site. Ausente ou vazio grava `null`. |
| `address.postal_code` | string | Sim | CEP, 8 dígitos após normalizar. |
| `address.street` | string | Sim | Logradouro. |
| `address.neighborhood` | string | Sim | Bairro. |
| `address.city` | string | Sim | Cidade. |
| `address.uf` | string | Sim | UF, 2 letras. Gravada em maiúsculas. |
| `address.complement` | string | Não | Complemento. Ausente ou vazio grava `null`. |
| `legal_representative.full_name` | string | Sim | Nome completo. |
| `legal_representative.cpf` | string | Sim | CPF, 11 dígitos após normalizar. Único entre cadastros. |
| `legal_representative.rg` | string | Sim | RG e órgão emissor, texto livre. |
| `legal_representative.birth_date` | date | Sim | Data de nascimento, `YYYY-MM-DD`. |
| `legal_representative.role` | string | Sim | Cargo ou vínculo. |
| `legal_representative.photo` | arquivo | Sim | Foto 3×4. PDF, JPG ou PNG, até 10 MB. |
| `bank_account.bank_name` | string | Sim | Banco. |
| `bank_account.agency` | string | Sim | Agência. |
| `bank_account.account_number` | string | Sim | Conta com dígito. |
| `bank_account.account_type` | enum | Sim | `checking` (corrente) ou `savings` (poupança). |
| `bank_account.pix_key_type` | enum | Não | `cpf`, `cnpj`, `email`, `phone` ou `random`. Em par com `pix_key`. |
| `bank_account.pix_key` | string | Não | Chave PIX. Em par com `pix_key_type`. |
| `documents.cnpj_card` | arquivo | Sim | Cartão CNPJ. |
| `documents.company_address_proof` | arquivo | Sim | Comprovante de endereço da empresa. |
| `documents.legal_rep_id` | arquivo | Sim | Documento de identidade do representante. |
| `documents.bank_proof` | arquivo | Sim | Comprovante bancário. |
| `truth_declared` | string | Sim | Exatamente `true`. Qualquer outro valor responde **400** e nada é salvo. |

Regras dos cinco arquivos:

| Regra | Valor |
| --- | --- |
| Tipos | `application/pdf`, `image/jpeg`, `image/png` |
| Tamanho | De 1 a 10.485.760 bytes (10 × 1024 × 1024) |
| Foto | Parte `legal_representative.photo` |
| Documentos | Uma parte por `document_type` |

PIX vai nos dois campos ou em nenhum. Um só dos dois responde **400**.

#### Respostas

**201 Created** — objeto [Cadastro](#cadastro). Na primeira gravação, `created_at` e `updated_at` coincidem, `truth_declared_at` é o instante do aceite e `email_send_status.state` é `not_sent`.

```json
{
  "id": "8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f",
  "truth_declared_at": "2026-12-02T18:05:00Z",
  "created_at": "2026-12-02T18:05:00Z",
  "updated_at": "2026-12-02T18:05:00Z",
  "email_send_status": {
    "state": "not_sent",
    "last_sent_at": null
  },
  "company": {
    "cnpj": "11222333000181",
    "legal_name": "Padaria Exemplo Ltda",
    "trade_name": "Padaria Exemplo",
    "opening_date": "2014-05-12",
    "email": "contato@padariaexemplo.com.br",
    "phone": "11987654321",
    "website": "https://padariaexemplo.com.br"
  },
  "address": {
    "postal_code": "01310100",
    "street": "Avenida Paulista",
    "neighborhood": "Bela Vista",
    "city": "São Paulo",
    "uf": "SP",
    "complement": "Sala 12"
  },
  "legal_representative": {
    "full_name": "Maria Souza",
    "cpf": "52998224725",
    "rg": "123456789 SSP/SP",
    "birth_date": "1986-09-03",
    "role": "Sócia-administradora",
    "photo": {
      "id": "11111111-2222-4333-8444-555555555551",
      "mime_type": "image/jpeg",
      "size_bytes": 245760,
      "original_filename": "foto-3x4.jpg",
      "download_path": "/v1/files/11111111-2222-4333-8444-555555555551",
      "created_at": "2026-12-02T18:05:00Z"
    }
  },
  "bank_account": {
    "bank_name": "Banco do Brasil",
    "agency": "1234-5",
    "account_number": "123456-7",
    "account_type": "checking",
    "pix_key_type": "email",
    "pix_key": "contato@padariaexemplo.com.br"
  },
  "documents": [
    {
      "document_type": "cnpj_card",
      "file": {
        "id": "11111111-2222-4333-8444-555555555552",
        "mime_type": "application/pdf",
        "size_bytes": 184320,
        "original_filename": "cartao-cnpj.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555552",
        "created_at": "2026-12-02T18:05:00Z"
      }
    },
    {
      "document_type": "company_address_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555553",
        "mime_type": "application/pdf",
        "size_bytes": 204800,
        "original_filename": "comprovante-endereco.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555553",
        "created_at": "2026-12-02T18:05:00Z"
      }
    },
    {
      "document_type": "legal_rep_id",
      "file": {
        "id": "11111111-2222-4333-8444-555555555554",
        "mime_type": "image/png",
        "size_bytes": 512000,
        "original_filename": "identidade.png",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555554",
        "created_at": "2026-12-02T18:05:00Z"
      }
    },
    {
      "document_type": "bank_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555555",
        "mime_type": "image/jpeg",
        "size_bytes": 307200,
        "original_filename": "comprovante-bancario.jpg",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555555",
        "created_at": "2026-12-02T18:05:00Z"
      }
    }
  ]
}
```

**400 Bad Request** — validação de campo, arquivo ausente, tipo ou tamanho inválido, PIX incompleto ou `truth_declared` diferente de `true`. Nada é salvo.

**401 Unauthorized** — sessão ausente ou expirada.

**409 Conflict** — o usuário já tem cadastro (`registration_exists`), ou o CNPJ e/ou o CPF pertencem a outro cadastro (`cnpj_conflict`, `cpf_conflict` ou `identifier_conflict`).

**500 Internal Server Error** — falha ao persistir. Nenhuma linha de cadastro, arquivo ou envio fica gravada.

#### Exemplo de requisição

```bash
curl -X POST "$BASE_URL/v1/registrations" \
  -H "Authorization: Bearer $TOKEN" \
  -F "company.cnpj=11.222.333/0001-81" \
  -F "company.legal_name=Padaria Exemplo Ltda" \
  -F "company.trade_name=Padaria Exemplo" \
  -F "company.opening_date=2014-05-12" \
  -F "company.email=contato@padariaexemplo.com.br" \
  -F "company.phone=11987654321" \
  -F "company.website=https://padariaexemplo.com.br" \
  -F "address.postal_code=01310-100" \
  -F "address.street=Avenida Paulista" \
  -F "address.neighborhood=Bela Vista" \
  -F "address.city=São Paulo" \
  -F "address.uf=SP" \
  -F "address.complement=Sala 12" \
  -F "legal_representative.full_name=Maria Souza" \
  -F "legal_representative.cpf=529.982.247-25" \
  -F "legal_representative.rg=123456789 SSP/SP" \
  -F "legal_representative.birth_date=1986-09-03" \
  -F "legal_representative.role=Sócia-administradora" \
  -F "legal_representative.photo=@foto-3x4.jpg;type=image/jpeg" \
  -F "bank_account.bank_name=Banco do Brasil" \
  -F "bank_account.agency=1234-5" \
  -F "bank_account.account_number=123456-7" \
  -F "bank_account.account_type=checking" \
  -F "bank_account.pix_key_type=email" \
  -F "bank_account.pix_key=contato@padariaexemplo.com.br" \
  -F "documents.cnpj_card=@cartao-cnpj.pdf;type=application/pdf" \
  -F "documents.company_address_proof=@comprovante-endereco.pdf;type=application/pdf" \
  -F "documents.legal_rep_id=@identidade.png;type=image/png" \
  -F "documents.bank_proof=@comprovante-bancario.jpg;type=image/jpeg" \
  -F "truth_declared=true"
```

#### Exemplo de resposta

O **201** é o JSON da seção Respostas. Um **400** de declaração ausente:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Há campos inválidos.",
    "fields": [
      {
        "name": "truth_declared",
        "message": "A declaração de veracidade é obrigatória."
      }
    ]
  }
}
```

---

### PUT /v1/registrations/me

**Resumo:** Substitui o cadastro salvo depois de uma nova revisão com declaração.

**Descrição:** A edição de uma seção e a atualização completa terminam nesta mesma rota. O cliente reúne o agregado (a seção alterada mais o restante já conhecido) e envia o `PUT`. Os campos de texto seguem a tabela do `POST /v1/registrations`: a requisição válida substitui empresa, endereço, representante e banco por inteiro. `truth_declared_at` e `updated_at` avançam para o instante desta confirmação, mesmo que os textos não tenham mudado. As linhas de `email_sends` permanecem.

Arquivo omitido mantém o binário e os metadados daquele slot. Arquivo enviado substitui o slot, e o arquivo anterior deixa de ser baixável. A troca é do pedido inteiro: um arquivo inválido responde **400** e o cadastro salvo não muda.

**Quem chama:** Usuário autenticado que já tem cadastro.

**Regra:** R06. Validações de campo e arquivo são as de R03; a declaração é a de R04.

**Autenticação:** Obrigatória.

#### Corpo da requisição

`Content-Type: multipart/form-data`

Mesmas partes de [POST /v1/registrations](#post-v1registrations). Diferença só nos arquivos:

| Parte | No POST | No PUT |
| --- | --- | --- |
| `legal_representative.photo` | Obrigatória | Opcional. Omitida mantém a foto salva; enviada substitui. |
| `documents.cnpj_card` | Obrigatória | Opcional, mesma regra de manter ou substituir. |
| `documents.company_address_proof` | Obrigatória | Opcional, mesma regra. |
| `documents.legal_rep_id` | Obrigatória | Opcional, mesma regra. |
| `documents.bank_proof` | Obrigatória | Opcional, mesma regra. |
| `truth_declared` | `true` | `true`. Outro valor responde **400** e o salvo permanece. |

Campo opcional ausente ou vazio (`trade_name`, `website`, `complement`, par de PIX) grava `null` e apaga o valor anterior.

#### Respostas

**200 OK** — objeto [Cadastro](#cadastro) já substituído. `created_at` é o da primeira gravação. `updated_at` e `truth_declared_at` são deste `PUT`. `email_send_status` continua derivado do histórico, que esta rota não apaga.

```json
{
  "id": "8d2c1f40-6b1e-4a7c-9f30-1c2b3a4d5e6f",
  "truth_declared_at": "2026-12-02T17:40:00Z",
  "created_at": "2026-11-20T13:00:00Z",
  "updated_at": "2026-12-02T17:40:00Z",
  "email_send_status": {
    "state": "sent",
    "last_sent_at": "2026-11-21T15:30:00Z"
  },
  "company": {
    "cnpj": "11222333000181",
    "legal_name": "Padaria Exemplo Ltda",
    "trade_name": null,
    "opening_date": "2014-05-12",
    "email": "contato@padariaexemplo.com.br",
    "phone": "11987654321",
    "website": null
  },
  "address": {
    "postal_code": "01310100",
    "street": "Avenida Paulista",
    "neighborhood": "Bela Vista",
    "city": "São Paulo",
    "uf": "SP",
    "complement": null
  },
  "legal_representative": {
    "full_name": "Maria Souza",
    "cpf": "52998224725",
    "rg": "123456789 SSP/SP",
    "birth_date": "1986-09-03",
    "role": "Sócia-administradora",
    "photo": {
      "id": "11111111-2222-4333-8444-555555555551",
      "mime_type": "image/jpeg",
      "size_bytes": 245760,
      "original_filename": "foto-3x4.jpg",
      "download_path": "/v1/files/11111111-2222-4333-8444-555555555551",
      "created_at": "2026-11-20T13:00:00Z"
    }
  },
  "bank_account": {
    "bank_name": "Banco do Brasil",
    "agency": "1234-5",
    "account_number": "123456-7",
    "account_type": "checking",
    "pix_key_type": null,
    "pix_key": null
  },
  "documents": [
    {
      "document_type": "cnpj_card",
      "file": {
        "id": "11111111-2222-4333-8444-55555555555a",
        "mime_type": "application/pdf",
        "size_bytes": 190000,
        "original_filename": "cartao-cnpj-atualizado.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-55555555555a",
        "created_at": "2026-12-02T17:40:00Z"
      }
    },
    {
      "document_type": "company_address_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555553",
        "mime_type": "application/pdf",
        "size_bytes": 204800,
        "original_filename": "comprovante-endereco.pdf",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555553",
        "created_at": "2026-11-20T13:00:00Z"
      }
    },
    {
      "document_type": "legal_rep_id",
      "file": {
        "id": "11111111-2222-4333-8444-555555555554",
        "mime_type": "image/png",
        "size_bytes": 512000,
        "original_filename": "identidade.png",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555554",
        "created_at": "2026-11-20T13:00:00Z"
      }
    },
    {
      "document_type": "bank_proof",
      "file": {
        "id": "11111111-2222-4333-8444-555555555555",
        "mime_type": "image/jpeg",
        "size_bytes": 307200,
        "original_filename": "comprovante-bancario.jpg",
        "download_path": "/v1/files/11111111-2222-4333-8444-555555555555",
        "created_at": "2026-11-20T13:00:00Z"
      }
    }
  ]
}
```

**400 Bad Request** — mesma validação do `POST`, com arquivos opcionais. O cadastro anterior permanece.

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — não há cadastro deste usuário.

**409 Conflict** — CNPJ ou CPF pertence a outro cadastro. O CNPJ e o CPF que já são deste cadastro continuam válidos.

**500 Internal Server Error** — falha ao substituir. O cadastro salvo, os arquivos e o histórico permanecem os de antes da chamada.

#### Exemplo de requisição

Substitui o cartão CNPJ, limpa fantasia, site, complemento e PIX, e mantém foto e os outros três documentos.

```bash
curl -X PUT "$BASE_URL/v1/registrations/me" \
  -H "Authorization: Bearer $TOKEN" \
  -F "company.cnpj=11222333000181" \
  -F "company.legal_name=Padaria Exemplo Ltda" \
  -F "company.trade_name=" \
  -F "company.opening_date=2014-05-12" \
  -F "company.email=contato@padariaexemplo.com.br" \
  -F "company.phone=11987654321" \
  -F "company.website=" \
  -F "address.postal_code=01310100" \
  -F "address.street=Avenida Paulista" \
  -F "address.neighborhood=Bela Vista" \
  -F "address.city=São Paulo" \
  -F "address.uf=SP" \
  -F "address.complement=" \
  -F "legal_representative.full_name=Maria Souza" \
  -F "legal_representative.cpf=52998224725" \
  -F "legal_representative.rg=123456789 SSP/SP" \
  -F "legal_representative.birth_date=1986-09-03" \
  -F "legal_representative.role=Sócia-administradora" \
  -F "bank_account.bank_name=Banco do Brasil" \
  -F "bank_account.agency=1234-5" \
  -F "bank_account.account_number=123456-7" \
  -F "bank_account.account_type=checking" \
  -F "bank_account.pix_key_type=" \
  -F "bank_account.pix_key=" \
  -F "documents.cnpj_card=@cartao-cnpj-atualizado.pdf;type=application/pdf" \
  -F "truth_declared=true"
```

#### Exemplo de resposta

O **200** é o JSON da seção Respostas.

---

### DELETE /v1/registrations/me

**Resumo:** Apaga o cadastro salvo, os arquivos e o histórico de envios.

**Descrição:** Hard delete do agregado. A conta em `users` permanece, e o próximo `GET /v1/registrations/me` responde **404**. A confirmação irreversível é da interface; cancelar essa confirmação significa não chamar esta rota.

**Quem chama:** Usuário autenticado que tem cadastro.

**Regra:** R07.

**Autenticação:** Obrigatória.

#### Respostas

**204 No Content** — sem corpo. Cadastro, metadados, binários e `email_sends` foram removidos.

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — não há cadastro deste usuário.

**500 Internal Server Error** — falha ao remover. O cadastro permanece utilizável.

#### Exemplo de requisição

```bash
curl -X DELETE "$BASE_URL/v1/registrations/me" \
  -H "Authorization: Bearer $TOKEN"
```

#### Exemplo de resposta

**204** sem corpo.

---

### GET /v1/files/{id}

**Resumo:** Baixa a foto 3×4 ou um documento do próprio usuário.

**Descrição:** Leitura binária usada pela visualização (R05). O `id` é o de `files` publicado em `download_path`. Arquivo de outro usuário recebe o mesmo **404** de um id inexistente.

**Quem chama:** Usuário autenticado dono do arquivo, via o cadastro dele.

**Regra:** R05.

**Autenticação:** Obrigatória.

#### Parâmetros de path

| Nome | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `id` | uuid | Sim | `files.id` do próprio usuário. |

#### Respostas

**200 OK** — corpo binário.

| Cabeçalho | Valor |
| --- | --- |
| `Content-Type` | `mime_type` gravado (`application/pdf`, `image/jpeg` ou `image/png`) |
| `Content-Disposition` | `attachment; filename="<original_filename>"` |
| `Content-Length` | `size_bytes` |

`storage_key` não aparece.

**400 Bad Request** — `id` não é UUID.

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — o arquivo não existe ou não pertence ao usuário. As duas situações usam a mesma mensagem.

#### Exemplo de requisição

```bash
curl -X GET "$BASE_URL/v1/files/11111111-2222-4333-8444-555555555552" \
  -H "Authorization: Bearer $TOKEN" \
  -o cartao-cnpj.pdf
```

#### Exemplo de resposta

```http
HTTP/1.1 200 OK
Content-Type: application/pdf
Content-Disposition: attachment; filename="cartao-cnpj.pdf"
Content-Length: 184320
```

O corpo são os bytes do arquivo.

---

### GET /v1/registrations/me/email-sends

**Resumo:** Lista o histórico de envios bem-sucedidos do cadastro salvo.

**Descrição:** Leitura de R05 e R08. Lista vazia é sucesso e significa “ainda não enviado”. Falha de envio não gera linha, então não aparece aqui.

**Quem chama:** Usuário autenticado com cadastro.

**Regra:** R05 e R08.

**Autenticação:** Obrigatória.

#### Respostas

**200 OK**

```json
{
  "email_sends": [
    {
      "id": "22222222-3333-4444-8555-666666666661",
      "sent_at": "2026-11-21T15:30:00Z",
      "recipient": "equipe@zello.example"
    }
  ]
}
```

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `email_sends` | array | Pode ser `[]`. Ordenado por `sent_at` decrescente. |
| `email_sends[].id` | uuid | `email_sends.id`. |
| `email_sends[].sent_at` | string | Instante do envio bem-sucedido. |
| `email_sends[].recipient` | string | Destinatário configurado da Zello no momento daquele envio. |

O exemplo de `recipient` ilustra o campo. O valor real é o configurado no servidor.

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — não há cadastro. Isso é diferente de histórico vazio: sem cadastro a lista não existe.

#### Exemplo de requisição

```bash
curl -X GET "$BASE_URL/v1/registrations/me/email-sends" \
  -H "Authorization: Bearer $TOKEN"
```

#### Exemplo de resposta

Cadastro existente e nenhum envio:

```json
{
  "email_sends": []
}
```

---

### POST /v1/registrations/me/email-sends

**Resumo:** Envia o cadastro persistido à equipe Zello e registra o sucesso.

**Descrição:** Sem corpo: o servidor lê o agregado já salvo e envia ao destinatário configurado. O conteúdo do cadastro não muda. Cada sucesso insere uma linha; reenvio acumula histórico. Falha de envio responde **500** e não insere linha.

**Quem chama:** Usuário autenticado com cadastro.

**Regra:** R08.

**Autenticação:** Obrigatória.

#### Corpo da requisição

Sem corpo. JSON enviado junto é ignorado.

#### Respostas

**201 Created**

```json
{
  "id": "22222222-3333-4444-8555-666666666661",
  "sent_at": "2026-12-02T18:20:00Z",
  "recipient": "equipe@zello.example"
}
```

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | uuid | Linha criada em `email_sends`. |
| `sent_at` | string | Instante do sucesso. |
| `recipient` | string | Destinatário configurado da Zello usado neste envio. |

**401 Unauthorized** — sessão ausente ou expirada.

**404 Not Found** — não há cadastro salvo. O que está só no cliente não é enviado.

**500 Internal Server Error** — o envio falhou. Nenhuma linha nova, e o cadastro permanece.

#### Exemplo de requisição

```bash
curl -X POST "$BASE_URL/v1/registrations/me/email-sends" \
  -H "Authorization: Bearer $TOKEN"
```

#### Exemplo de resposta

```json
{
  "id": "22222222-3333-4444-8555-666666666662",
  "sent_at": "2026-12-02T18:20:00Z",
  "recipient": "equipe@zello.example"
}
```

## Modelos

Os objetos abaixo são os que as rotas devolvem. Identificadores internos de `company_profiles`, `company_addresses`, `legal_representatives`, `bank_accounts` e `registration_documents` ficam de fora: o cliente fala com `/me` e com `files.id`.

### Cadastro

Agregado de `GET /v1/registrations/me`, `POST /v1/registrations` e `PUT /v1/registrations/me`.

| Campo | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| `id` | uuid | Não | `registrations.id`. |
| `truth_declared_at` | string | Não | Instante do aceite desta gravação. |
| `created_at` | string | Não | Primeira confirmação. |
| `updated_at` | string | Não | Última confirmação (`POST` ou `PUT`). |
| `email_send_status` | objeto | Não | Derivado de `email_sends`. Não é coluna. |
| `email_send_status.state` | enum | Não | `not_sent` sem linhas; `sent` com uma ou mais. |
| `email_send_status.last_sent_at` | string | Sim | Maior `sent_at`. `null` quando `not_sent`. |
| `company` | objeto | Não | Espelho de `company_profiles`, sem ids. |
| `company.cnpj` | string | Não | 14 dígitos. |
| `company.legal_name` | string | Não | Razão social. |
| `company.trade_name` | string | Sim | Nome fantasia. |
| `company.opening_date` | string | Não | `YYYY-MM-DD`. |
| `company.email` | string | Não | E-mail da empresa. |
| `company.phone` | string | Não | Telefone. |
| `company.website` | string | Sim | Site. |
| `address` | objeto | Não | Espelho de `company_addresses`, sem ids. |
| `address.postal_code` | string | Não | 8 dígitos. |
| `address.street` | string | Não | Logradouro. |
| `address.neighborhood` | string | Não | Bairro. |
| `address.city` | string | Não | Cidade. |
| `address.uf` | string | Não | 2 letras maiúsculas. |
| `address.complement` | string | Sim | Complemento. |
| `legal_representative` | objeto | Não | Espelho de `legal_representatives`, sem ids de linha. |
| `legal_representative.full_name` | string | Não | Nome completo. |
| `legal_representative.cpf` | string | Não | 11 dígitos. |
| `legal_representative.rg` | string | Não | RG e órgão emissor. |
| `legal_representative.birth_date` | string | Não | `YYYY-MM-DD`. |
| `legal_representative.role` | string | Não | Cargo ou vínculo. |
| `legal_representative.photo` | [Arquivo](#arquivo) | Não | Foto 3×4. |
| `bank_account` | objeto | Não | Espelho de `bank_accounts`, sem id. |
| `bank_account.bank_name` | string | Não | Banco. |
| `bank_account.agency` | string | Não | Agência. |
| `bank_account.account_number` | string | Não | Conta com dígito. |
| `bank_account.account_type` | enum | Não | `checking` ou `savings`. |
| `bank_account.pix_key_type` | enum | Sim | `cpf`, `cnpj`, `email`, `phone`, `random`, ou `null`. |
| `bank_account.pix_key` | string | Sim | `null` junto com `pix_key_type`. |
| `documents` | array | Não | Quatro itens, nesta ordem: `cnpj_card`, `company_address_proof`, `legal_rep_id`, `bank_proof`. |
| `documents[].document_type` | enum | Não | Um dos quatro valores acima. |
| `documents[].file` | [Arquivo](#arquivo) | Não | Anexo do slot. |

O JSON completo está no **200** de `GET /v1/registrations/me`.

### Arquivo

Metadados públicos de `files`. Usado na foto e em cada documento.

| Campo | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| `id` | uuid | Não | `files.id`, usado em `GET /v1/files/{id}`. |
| `mime_type` | string | Não | `application/pdf`, `image/jpeg` ou `image/png`. |
| `size_bytes` | integer | Não | Tamanho em bytes, entre 1 e 10.485.760. |
| `original_filename` | string | Não | Nome original do upload. |
| `download_path` | string | Não | Caminho absoluto na API, sem host: `/v1/files/{id}`. |
| `created_at` | string | Não | Criação deste arquivo. Troca de slot gera id e `created_at` novos. |

### Envio de e-mail

Item de `email_sends` em `GET` e `POST .../email-sends`.

| Campo | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| `id` | uuid | Não | Identificador do envio bem-sucedido. |
| `sent_at` | string | Não | Instante do sucesso. |
| `recipient` | string | Não | Destinatário configurado da Zello naquele envio. |

### Consulta de CEP

Corpo de **200** em `GET /v1/postal-codes/{postal_code}`.

| Campo | Tipo | Nulo | Descrição |
| --- | --- | --- | --- |
| `postal_code` | string | Não | 8 dígitos. |
| `street` | string | Não | Logradouro. |
| `neighborhood` | string | Não | Bairro. |
| `city` | string | Não | Cidade. |
| `uf` | string | Não | UF. |

### Erro

Corpo JSON de **400**, **401**, **404**, **409** e **500**. **204** não tem corpo.

```json
{
  "error": {
    "code": "validation_error",
    "message": "Há campos inválidos.",
    "fields": [
      {
        "name": "company.cnpj",
        "message": "CNPJ inválido."
      }
    ]
  }
}
```

| Campo | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `error.code` | string | Sim | Código estável da tabela abaixo. |
| `error.message` | string | Sim | Frase curta para a interface. |
| `error.fields` | array | Não | Presente em `validation_error` e em conflito de CNPJ/CPF. Lista todos os problemas daquela classe, não só o primeiro. |
| `error.fields[].name` | string | Sim | Parte do formulário, como `company.cnpj` ou `documents.bank_proof`. |
| `error.fields[].message` | string | Sim | Motivo daquele campo. |

## Referência de erros

Ordem em que a API decide o status, para o teste não depender de qual falha aparece primeiro:

1. Sessão (**401**) em toda rota autenticada.
2. Recurso `/me` inexistente (**404**), antes de ler o corpo.
3. No `POST /v1/registrations`, cadastro deste usuário já existente (**409** `registration_exists`), antes de validar o corpo.
4. Validação de campos e arquivos (**400**).
5. CNPJ ou CPF de outro cadastro (**409**).
6. Falha ao persistir, apagar ou enviar (**500**), com o estado anterior intacto.

| HTTP | `error.code` | Quando | O que o cliente faz |
| --- | --- | --- | --- |
| **400** | `validation_error` | Campo obrigatório vazio, formato inválido, enum fora da lista, data ilegível, PIX pela metade, `truth_declared` diferente de `true`, parte desconhecida, arquivo ausente no `POST`, tipo fora de PDF/JPG/PNG, arquivo vazio ou acima de 10 MB, `postal_code` ou `id` de arquivo mal formado | Corrige os itens de `fields` e reenvia o agregado |
| **401** | `invalid_credentials` | Login com e-mail bem formado e credencial que não autentica. Não revela se a conta existe | Permanece sem sessão |
| **401** | `unauthenticated` | Cabeçalho ausente, token inválido ou sessão expirada | Pede login de novo |
| **404** | `not_found` | Sem cadastro em rota `/me`; arquivo inexistente ou de outro usuário; CEP sem retorno | Home vazia, ou preenchimento manual do endereço, ou arquivo indisponível |
| **409** | `registration_exists` | `POST /v1/registrations` e o usuário já tem cadastro | Segue para `PUT /v1/registrations/me` |
| **409** | `cnpj_conflict` | `company.cnpj` já usado em outro cadastro | `fields` aponta `company.cnpj` |
| **409** | `cpf_conflict` | `legal_representative.cpf` já usado em outro cadastro | `fields` aponta `legal_representative.cpf` |
| **409** | `identifier_conflict` | CNPJ e CPF de outros cadastros conflitam na mesma requisição | `fields` lista os dois |
| **500** | `persist_failed` | `POST` ou `PUT` do cadastro não concluiu a gravação | O salvo anterior (se havia) continua valendo; nada parcial fica visível |
| **500** | `delete_failed` | `DELETE` não concluiu | O cadastro segue disponível |
| **500** | `email_send_failed` | O e-mail não foi enviado | O histórico não ganha linha |

Mensagens estáveis:

| `error.code` | `error.message` |
| --- | --- |
| `validation_error` | Há campos inválidos. |
| `invalid_credentials` | E-mail ou senha inválidos. |
| `unauthenticated` | Sessão ausente ou expirada. |
| `not_found` | Cadastro não encontrado. / Arquivo não encontrado. / CEP não encontrado. |
| `registration_exists` | Este usuário já possui um cadastro. |
| `cnpj_conflict` | Este CNPJ já está vinculado a outro cadastro. |
| `cpf_conflict` | Este CPF já está vinculado a outro cadastro. |
| `identifier_conflict` | CNPJ e CPF já estão vinculados a outro cadastro. |
| `persist_failed` | Não foi possível salvar o cadastro. |
| `delete_failed` | Não foi possível excluir o cadastro. |
| `email_send_failed` | Não foi possível enviar o cadastro. |

Mensagens de campo usadas na validação:

| Situação | `fields[].message` |
| --- | --- |
| Obrigatório vazio | Campo obrigatório. |
| E-mail inválido | E-mail inválido. |
| CNPJ inválido | CNPJ inválido. |
| CPF inválido | CPF inválido. |
| CEP que não tem 8 dígitos | CEP inválido. |
| Data fora de `YYYY-MM-DD` | Data inválida. |
| UF diferente de 2 letras | UF inválida. |
| `account_type` ou `pix_key_type` fora do enum | Valor inválido. |
| Só um lado do par PIX | Informe o tipo e a chave PIX, ou omita os dois. |
| `truth_declared` diferente de `true` | A declaração de veracidade é obrigatória. |
| Arquivo obrigatório ausente no `POST` | Arquivo obrigatório. |
| Tipo de arquivo | O arquivo deve ser PDF, JPG ou PNG. |
| Tamanho | O arquivo excede 10 MB. |
| Arquivo vazio | Arquivo vazio. |

## Rastreio regra → endpoint (R01–R08)

| Regra | O que a API cobre | Onde |
| --- | --- | --- |
| **R01** Autenticar convidado | E-mail e senha; credencial ruim sem revelar se a conta existe | `POST /v1/auth/login` → **200** ou **401** `invalid_credentials` |
| **R01** Sessão seguinte | Pedidos seguintes carregam o token | `Authorization: Bearer` nas demais rotas; falha → **401** `unauthenticated` |
| **R01** Home conforme o cadastro | Distingue estado vazio e cadastro salvo logo após o login | `has_registration` |
| **R02** Sem cadastro | Estado vazio; visualizar, editar, excluir e enviar indisponíveis | `GET /v1/registrations/me` → **404**; `PUT`, `DELETE` e `email-sends` → **404** |
| **R02** Checklist dos 4 documentos | Orientação de interface, sem recurso | tipos em `documents[].document_type` só depois de salvar |
| **R02** Iniciar o formulário | Não cria linha | nenhum `POST` até a confirmação de R04 |
| **R03** Etapas no cliente | Empresa, endereço, representante, banco e documentos valem na gravação | campos do `POST` e do `PUT` |
| **R03** CEP | Preenchimento automático; sem retorno, preenchimento manual | `GET /v1/postal-codes/{postal_code}` → **200** ou **404** |
| **R03** Arquivos | Foto 3×4 e 4 slots, PDF/JPG/PNG, até 10 MB | partes de arquivo no `POST` e no `PUT`; leitura em `GET /v1/files/{id}` |
| **R03** PIX opcional | Conta obrigatória; PIX em par | `bank_account.*` |
| **R04** Revisar e salvar | Declaração obrigatória e persistência do agregado inteiro | `POST /v1/registrations` com `truth_declared=true` → **201** |
| **R04** Um cadastro por usuário | Segundo criar é conflito | **409** `registration_exists` |
| **R04** Falha ao persistir | Nada passa a constar como salvo | **500** `persist_failed` |
| **R05** Visualizar o salvo | Agregado da última confirmação | `GET /v1/registrations/me` |
| **R05** Documentos | Metadados e download do próprio usuário | `download_path` e `GET /v1/files/{id}` |
| **R05** Status de envio | Derivado; cadastro pode existir sem envio | `email_send_status`; lista em `GET .../email-sends` |
| **R06** Editar seção ou o todo | A mesma substituição, depois de nova declaração | `PUT /v1/registrations/me` |
| **R06** Histórico preservado | Envio não some na edição | `PUT` não apaga `email_sends` |
| **R06** Sair sem confirmar | O salvo permanece | ausência de `PUT`; `PUT` inválido → **400** ou **500** sem substituir |
| **R07** Excluir | Remove dados, arquivos e histórico; a conta fica | `DELETE /v1/registrations/me` → **204** |
| **R07** Confirmação | Passo da interface | a API só vê o `DELETE` |
| **R07** Falha ao remover | Cadastro segue no estado salvo | **500** `delete_failed` |
| **R08** Enviar o persistido | Sem corpo; destinatário configurado da Zello | `POST /v1/registrations/me/email-sends` → **201** |
| **R08** Histórico, inclusive vazio | Lista completa, mais recente primeiro | `GET /v1/registrations/me/email-sends` → **200** com `[]` ou itens |
| **R08** Reenvio | Cada sucesso acrescenta uma linha | novo `POST` |
| **R08** Falha de envio | Histórico não ganha linha | **500** `email_send_failed` |

## Fora do contrato

| Item | Situação na v1 |
| --- | --- |
| Criar conta | Acesso só por convite. Sem rota de cadastro de usuário |
| Esqueci a senha | Sem rota de recuperação |
| Logout e renovação de token | Sem rota. Sessão inválida responde **401** |
| Checklist de 9 documentos | A v1 usa os 4 slots de `document_type` |
| Rascunho e `PATCH` por seção | O cliente guarda o preenchimento. Só `POST` e `PUT` persistem, com declaração |
| Upload solto de arquivo | Arquivo entra no `POST` ou no `PUT` do cadastro |
| Provedor externo de CEP | Só o resultado (`street`, `neighborhood`, `city`, `uf`) ou **404** |
| Paginação e rate limit | Fora deste contrato |

## Premissas inferidas

O requisito descreve comportamento de produto. Onde ele não escolhe o detalhe HTTP, este documento fixa o seguinte:

| Premissa | Efeito no contrato |
| --- | --- |
| Sessão vira Bearer token opaco | Cabeçalho `Authorization`. Forma interna do token (JWT ou outro) não é parte do contrato. Sem refresh, logout nem prazo publicado |
| Envelope `error.code` / `error.message` / `error.fields` | Corpo único para 400, 401, 404, 409 e 500 |
| Agrupamento `company`, `address`, `legal_representative`, `bank_account`, `documents` | Nomes de coluna iguais aos do banco; o prefixo só separa a seção |
| Partes multipart com ponto | Exemplo: `company.cnpj`, `documents.cnpj_card` |
| `email_send_status` | Objeto derivado, porque o modelo não tem coluna de status |
| `download_path` | Caminho `/v1/files/{id}`, sem esquema nem host |
| Limite de 10 MB | 10.485.760 bytes |
| Download | `Content-Type` do `mime_type` e `Content-Disposition` com `original_filename` |
| CEP no path | Exatamente 8 dígitos. Valor com hífen no path é **400**; no formulário do cadastro a pontuação é normalizada |
| CNPJ, CPF e CEP no formulário | Máscara aceita na entrada; resposta só com dígitos |
| Campo desconhecido | **400** `validation_error` |
| Corpo em `POST .../email-sends` | Ignorado. A rota não tem campos |
