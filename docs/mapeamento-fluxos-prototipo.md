# Mapeamento de fluxos do protótipo Confere

Fonte: [Figma Mobile (`5:93`)](https://www.figma.com/design/PZ5G58KjTlTGkCCyPaF2AV/Untitled?node-id=5-93)  
Tarefa: [Mapear os fluxos do protótipo](https://app.clickup.com/t/86e42mf4k)

## Escopo da versão 1

Na primeira versão, o usuário convidado entra com e-mail e senha, preenche o cadastro da pessoa jurídica em etapas, revisa e salva, depois visualiza, edita, exclui ou envia o cadastro por e-mail.

Regra confirmada: **não existe tela de criar conta**; o acesso nasce por **convite por e-mail**.

Essa frase é o limite da v1: autenticação por convite, cadastro em 6 etapas, revisão/salvamento e gestão do cadastro salvo na Home (editar, excluir, enviar por e-mail). Documentos obrigatórios são os **4 slots** da etapa Documentos. O que fica de fora — recuperação de senha e self-service de conta — está nas listas **Fica para depois** e **Sai**.

## Inventário das telas

Nove frames na seção Mobile (`5:93`). Para cada tela: quem usa, o que faz e o resultado.

### 1. Login (`5:94`)

- **Quem usa:** Usuário convidado (conta já criada por e-mail).
- **O que faz:** Informa e-mail e senha; toca em **Entrar**. No layout há também o link **Esqueci minha senha** e o botão **Criar conta** (self-service fora do escopo da v1).
- **Resultado:** Autentica e abre a **Home vazia** (sem cadastro) ou a **Home cadastro salvo** (com cadastro).

### 2. Home vazia (`5:130`)

- **Quem usa:** Usuário autenticado sem cadastro salvo.
- **O que faz:** Vê o estado vazio (“Você ainda não tem um cadastro salvo”), a checklist **O que você vai precisar** e toca em **Iniciar cadastro**. O padrão da checklist são os **4 documentos** da etapa Documentos (não a lista de 9 itens que aparece no Figma).
- **Resultado:** Abre a etapa 1 do formulário (**Dados da empresa**).

### 3. Dados da empresa (`5:200`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **1 de 6** (~17%). Preenche identificação (CNPJ, razão social, nome fantasia, data de abertura) e contato (e-mail da empresa, telefone, site). Navega com **Voltar** / **Continuar**.
- **Resultado:** Avança para **Endereço da empresa**.

### 4. Endereço da empresa (`5:302`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **2 de 6** (~33%). Informa CEP (com preenchimento automático do endereço), endereço, bairro, cidade, UF e complemento.
- **Resultado:** Avança para **Representante legal**.

### 5. Representante legal (`5:391`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **3 de 6** (~50%). Envia foto 3×4 e preenche nome completo, CPF, RG/órgão emissor, data de nascimento e cargo/vínculo com a empresa.
- **Resultado:** Avança para **Dados bancários**.

### 6. Dados bancários (`5:507`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **4 de 6** (~67%). Preenche conta (banco, agência, conta com dígito, tipo de conta) e, se quiser, PIX opcional (tipo de chave e chave).
- **Resultado:** Avança para **Documentos obrigatórios**.

### 7. Documentos obrigatórios (`5:601`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **5 de 6** (~83%). Anexa 4 arquivos obrigatórios (PDF/JPG/PNG, até 10 MB): Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal e comprovante bancário.
- **Resultado:** Avança para **Revisão e envio**.

### 8. Revisão e envio (`5:700`)

- **Quem usa:** Usuário em cadastro novo ou em edição.
- **O que faz:** Etapa **6 de 6** (100%). Confere as seções (empresa, endereço, representante, banco, documentos), pode **Editar** cada uma, marca a declaração de veracidade e confirma.
- **Resultado:** Salva o cadastro e leva à **Home cadastro salvo**.

### 9. Home cadastro salvo (`5:855`)

- **Quem usa:** Usuário autenticado com cadastro já salvo.
- **O que faz:** Visualiza os dados por seção; pode **Excluir tudo** (abre modal de confirmação), **Atualizar dados**, **Editar** seção, **Enviar por e-mail** e consultar o **Histórico de envios** (inclui estado vazio: “Nenhum envio realizado.”).
- **Resultado:** Mantém o cadastro na Home; edição/atualização retorna às etapas do formulário; exclusão confirmada limpa tudo; envio registra no histórico.

## Fluxos

### Fluxo inicial (primeiro cadastro)

Usuário convidado que ainda não tem cadastro salvo.

```mermaid
flowchart LR
  Login --> HomeVazia
  HomeVazia --> FormEmpresa
  FormEmpresa --> FormEndereco
  FormEndereco --> FormRep
  FormRep --> FormBanco
  FormBanco --> FormDocs
  FormDocs --> Revisao
  Revisao --> HomeSalva
```

1. **Login** — informa e-mail e senha e toca em **Entrar**.
2. **Home vazia** — vê o estado “Você ainda não tem um cadastro salvo”, a checklist **O que você vai precisar** (4 documentos obrigatórios) e toca em **Iniciar cadastro**.
3. **Dados da empresa** (etapa 1/6) — preenche identificação e contato; **Continuar**.
4. **Endereço da empresa** (etapa 2/6) — preenche endereço; **Continuar**.
5. **Representante legal** (etapa 3/6) — envia foto 3×4 e preenche dados pessoais; **Continuar**.
6. **Dados bancários** (etapa 4/6) — preenche conta e, se quiser, PIX; **Continuar**.
7. **Documentos obrigatórios** (etapa 5/6) — anexa os 4 arquivos; **Continuar**.
8. **Revisão e envio** (etapa 6/6) — confere as seções (pode **Editar** qualquer uma), marca a declaração de veracidade e confirma.
9. **Home cadastro salvo** — cadastro fica disponível no perfil para visualizar, editar, excluir ou enviar por e-mail.

Em qualquer etapa do formulário, **Voltar** retorna à etapa anterior; na revisão, **Voltar ao painel** volta à Home.

### Fluxo com dados (cadastro já salvo)

Usuário autenticado que já concluiu o fluxo inicial. Após o Login, cai direto na **Home cadastro salvo**, com dados por seção, status de envio (“Cadastro ainda não enviado” / atualizado em…) e **Histórico de envios**.

```mermaid
flowchart TD
  Login --> HomeSalva
  HomeSalva --> ModalConfirmacao
  HomeSalva --> AtualizarDados
  HomeSalva --> EditarSecao
  HomeSalva --> EnviarEmail
  ModalConfirmacao -->|Confirmar| HomeVazia
  ModalConfirmacao -->|Cancelar| HomeSalva
  AtualizarDados --> Formulario
  EditarSecao --> Formulario
  Formulario --> Revisao
  Revisao --> HomeSalva
  EnviarEmail --> HomeSalva
```

Ações a partir da Home cadastro salvo:

| Ação | O que acontece | Resultado |
| --- | --- | --- |
| **Excluir tudo** | Abre a **modal de confirmação**; só remove o cadastro se o usuário confirmar. | Confirmado → **Home vazia**; cancelado → permanece na **Home cadastro salvo**. |
| **Atualizar dados** | Reabre o formulário para revisão/atualização do cadastro inteiro. | Percorre as etapas do formulário até **Revisão e envio** e retorna à **Home cadastro salvo**. |
| **Editar** (por seção) | Em cada card (empresa, endereço, representante, banco, documentos) abre a etapa correspondente. | Depois de salvar/continuar, o usuário volta ao fluxo de formulário/revisão e termina de novo na **Home cadastro salvo**. |
| **Enviar por e-mail** | Dispara o envio do cadastro para a equipe Zello. | Mantém a Home; o envio passa a aparecer no **Histórico de envios** (hoje o protótipo mostra o estado vazio: “Nenhum envio realizado.”). |

Resumo: Login → Home cadastro salvo → uma das ações acima; edição/atualização retorna às telas de formulário e à revisão; exclusão passa pela modal de confirmação; envio registra no histórico sem sair da Home.

### Fluxo de exclusão (com confirmação)

Usuário na **Home cadastro salvo** que toca em **Excluir tudo**. A exclusão não é imediata: antes abre uma **modal de confirmação**.

```mermaid
flowchart TD
  HomeSalva -->|Excluir tudo| ModalConfirmacao
  ModalConfirmacao -->|Confirmar exclusão| ExcluirCadastro
  ModalConfirmacao -->|Cancelar| HomeSalva
  ExcluirCadastro --> HomeVazia
```

1. **Home cadastro salvo** — usuário toca em **Excluir tudo**.
2. **Modal de confirmação** — avisa que a ação remove dados e documentos de forma irreversível e pede confirmação.
3. **Cancelar** — fecha a modal e permanece na **Home cadastro salvo**, sem alterações.
4. **Confirmar exclusão** — remove o cadastro completo (dados e documentos) e leva à **Home vazia**; o usuário precisa iniciar um novo cadastro se quiser cadastrar de novo.

Observação: a modal ainda não existe como frame no protótipo Figma; entra no escopo da v1 como passo obrigatório antes da exclusão.

## Classificação para a v1

Decisão de escopo a partir do protótipo Mobile (`5:93`) e da regra de acesso por convite.

### Entra agora

| Item | Motivo |
| --- | --- |
| Login com e-mail e senha (conta já criada por convite) | Único ponto de entrada no Figma; sem autenticação o restante do fluxo não abre. |
| Home vazia + iniciar cadastro | Estado inicial pós-login e gatilho do formulário; checklist com os mesmos 4 documentos da etapa Documentos. |
| Formulário em 6 etapas (empresa, endereço, representante, banco, documentos, revisão) | Núcleo do produto no protótipo; documentos obrigatórios = 4 slots (Cartão CNPJ, comprovante de endereço, identidade do representante, comprovante bancário). |
| Salvar cadastro e ver Home com dados | Fecha o fluxo inicial e mostra o resultado persistido. |
| Editar seção / atualizar dados | Permite corrigir ou completar o cadastro sem recomeçar do zero. |
| Excluir tudo + modal de confirmação | Ação explícita na Home salva; a modal evita exclusão acidental; só após confirmar o cadastro é zerado e a Home vazia é exibida. |
| Enviar por e-mail + histórico de envios (estado vazio incluso) | Entrega o cadastro à equipe e registra envios; o estado vazio já está no protótipo. |

### Fica para depois

| Item | Motivo |
| --- | --- |
| Esqueci minha senha | No Login existe só o link; não há tela nem fluxo desenhado no protótipo. |

### Sai

| Item | Motivo |
| --- | --- |
| Botão/tela **Criar conta** no Login | O botão aparece no Figma, mas o cadastro nasce por convite por e-mail; self-service de conta não faz parte do modelo de acesso da v1. |
| Checklist da Home com 9 documentos | Não é o padrão. A lista correta é a dos **4 slots** da etapa Documentos (Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal, comprovante bancário). A lista de 9 itens do Figma (contrato social, CND, CRF, CNDT, plano de saúde etc.) fica de fora. |
