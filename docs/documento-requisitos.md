# Documento de requisitos — Confere v1

Fonte de escopo: [docs/mapeamento-fluxos-prototipo.md](mapeamento-fluxos-prototipo.md)  
Protótipo (navegação e UI): [Figma Mobile (`5:93`)](https://www.figma.com/design/PZ5G58KjTlTGkCCyPaF2AV/Untitled?node-id=5-93)  
Tarefa: [Documento de requisitos](https://app.clickup.com/t/86e42mf4m)

Este documento descreve **funcionalidades**: o que o sistema precisa fazer, com regras testáveis e erros. Não reinventa inventário de telas nem caminhos de navegação (isso está no mapeamento) e **não** define modelo de dados. Navegação, layout e copy ficam no Figma.

## Escopo da versão 1

Na primeira versão, o usuário convidado autentica com e-mail e senha, inicia e preenche o cadastro da pessoa jurídica em etapas, revisa e salva, depois visualiza, edita, exclui ou envia o cadastro por e-mail.

**Ator principal:** usuário convidado por e-mail (conta já criada; não existe self-service de criar conta).

Limite da v1: autenticação por convite, cadastro PJ em etapas (empresa, endereço, representante, banco, documentos, revisão), persistência e gestão do cadastro salvo (editar, excluir, enviar por e-mail). Documentos obrigatórios são os **4 slots** definidos neste documento.

### Cobertura das capacidades da v1

Cada capacidade abaixo tem funcionalidade com **quem usa**, **comportamento esperado**, **erros principais** e **regras de negócio**.

| Capacidade | IDs | Funcionalidades |
| --- | --- | --- |
| **Autenticação** | R01 | Autenticar usuário convidado |
| **Cadastro PJ** | R02, R03, R04 | Iniciar cadastro; preencher em etapas; revisar e salvar |
| **Gestão do cadastro** | R05, R06, R07 | Visualizar; editar; excluir |
| **Envio** | R08 | Enviar cadastro por e-mail + histórico |

| ID | Funcionalidade | Cobre (Entra agora) |
| --- | --- | --- |
| R01 | Autenticar usuário convidado | Login com e-mail e senha |
| R02 | Iniciar cadastro PJ | Estado sem cadastro + checklist dos 4 documentos |
| R03 | Preencher cadastro em etapas | Dados da empresa, endereço, representante, banco e documentos |
| R04 | Revisar e salvar cadastro | Revisão, declaração de veracidade e persistência |
| R05 | Visualizar cadastro salvo | Consulta do cadastro persistido e status de envio |
| R06 | Editar cadastro | Edição por seção e atualização completa |
| R07 | Excluir cadastro | Remoção total com confirmação |
| R08 | Enviar cadastro por e-mail | Envio à equipe Zello e histórico (incluindo vazio) |

---

## R01 — Autenticar usuário convidado

### Quem usa

Usuário convidado (conta já criada por e-mail).

### Objetivo

Autenticar a conta convidada com e-mail e senha e liberar o acesso autenticado ao Confere.

### Comportamento esperado

1. O usuário informa e-mail e senha válidos da conta convidada.
2. O sistema autentica a sessão.
3. Se não houver cadastro salvo, o usuário fica no estado sem cadastro; se houver, no estado com cadastro salvo.

### Campos obrigatórios

| Campo | Regra |
| --- | --- |
| E-mail | Obrigatório; formato de e-mail válido. |
| Senha | Obrigatória. |

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| E-mail ou senha vazios | Não autentica; bloqueia o envio até os dois campos estarem preenchidos. |
| E-mail em formato inválido | Não autentica; indica que o e-mail está inválido. |
| Credenciais incorretas / conta inexistente | Não autentica; mantém o usuário sem sessão. |
| Sessão expirada ao tentar usar o app | Exige novo login; não mantém acesso autenticado. |

### Regras de negócio

- Só entram contas convidadas; **não há criação de conta** na v1.
- Login bem-sucedido posiciona o usuário conforme existência (ou não) de cadastro salvo.
- Recuperação de senha e self-service de conta podem existir no protótipo, mas **não fazem parte do comportamento da v1** (ver Fora do escopo).

---

## R02 — Iniciar cadastro PJ

### Quem usa

Usuário autenticado sem cadastro salvo.

### Objetivo

Deixar claro que ainda não há cadastro e permitir o início do preenchimento da pessoa jurídica.

### Comportamento esperado

1. O sistema apresenta o estado sem cadastro.
2. Exibe a checklist do que será necessário, alinhada aos **4 documentos** obrigatórios.
3. Ao iniciar o cadastro, o usuário passa a preencher o formulário a partir dos dados da empresa.

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Sem sessão / não autenticado | Não libera o estado autenticado; exige login. |
| Já existe cadastro salvo | Não apresenta o estado sem cadastro; apresenta o cadastro salvo. |

### Regras de negócio

- Checklist do estado sem cadastro = **4 documentos** obrigatórios (Cartão CNPJ, comprovante de endereço da empresa, documento de identidade do representante legal, comprovante bancário) — **não** a lista de 9 itens do Figma.
- Iniciar cadastro é o único gatilho para abrir um formulário novo a partir do estado sem cadastro.
- Sem cadastro salvo, as ações de visualizar, editar, excluir e enviar **não** estão disponíveis.

---

## R03 — Preencher cadastro em etapas

### Quem usa

Usuário autenticado em cadastro novo ou em edição/atualização.

### Objetivo

Coletar (ou corrigir) os dados da pessoa jurídica por etapas, com validação antes de avançar.

### Comportamento esperado

O sistema coleta os dados nesta ordem:

1. **Dados da empresa** — identificação (CNPJ, razão social, data de abertura; nome fantasia opcional) e contato (e-mail da empresa, telefone; site opcional).
2. **Endereço da empresa** — CEP (com preenchimento automático quando possível), endereço, bairro, cidade, UF e complemento.
3. **Representante legal** — foto 3×4, nome completo, CPF, RG/órgão emissor, data de nascimento e cargo/vínculo.
4. **Dados bancários** — banco, agência, conta com dígito e tipo de conta; opcionalmente tipo de chave PIX e chave.
5. **Documentos obrigatórios** — anexa os 4 arquivos (PDF/JPG/PNG, até 10 MB cada).

Em qualquer etapa, o usuário pode voltar à etapa anterior. Avanço só ocorre com os obrigatórios da etapa atual válidos. Ao concluir as etapas de dados, segue para revisão e salvamento (R04).

### Campos e anexos obrigatórios

| Etapa | Obrigatório | Observação |
| --- | --- | --- |
| Dados da empresa | CNPJ, razão social, data de abertura, e-mail, telefone | Nome fantasia e site são **opcionais**. Formatos inválidos (ex.: CNPJ, e-mail) bloqueiam avanço. |
| Endereço | CEP, endereço, bairro, cidade, UF | Complemento é **opcional**. CEP tenta preenchimento automático; se falhar, preenchimento manual permanece possível. |
| Representante | Foto 3×4, nome completo, CPF, RG/órgão emissor, data de nascimento, cargo/vínculo | Sem foto, não avança. |
| Dados bancários | Banco, agência, conta com dígito, tipo de conta | PIX (tipo e chave) é opcional. |
| Documentos | 4 slots: Cartão CNPJ; comprovante de endereço da empresa; identidade do representante; comprovante bancário | Aceitos PDF/JPG/PNG; máximo **10 MB** por arquivo. |

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Campo obrigatório vazio ao avançar | Bloqueia avanço; permanece na etapa até preencher o obrigatório. |
| Formato inválido (ex.: CNPJ, CPF, e-mail, CEP) | Bloqueia avanço; indica o campo inválido. |
| CEP sem retorno de endereço | Mantém o usuário na etapa; permite preenchimento manual. |
| Foto 3×4 ausente | Bloqueia avanço até anexar a foto. |
| Arquivo com tipo diferente de PDF/JPG/PNG | Rejeita o anexo; não conta como documento preenchido. |
| Arquivo maior que 10 MB | Rejeita o anexo; não conta como documento preenchido. |
| Um ou mais dos 4 documentos faltando | Bloqueia avanço na etapa de documentos. |
| Sem sessão no meio do preenchimento | Interrompe o fluxo autenticado; exige login de novo. |

### Regras de negócio

- Ordem fixa: empresa → endereço → representante → banco → documentos → revisão.
- PIX é **opcional**; conta bancária (banco, agência, conta com dígito, tipo) é obrigatória.
- Documentos obrigatórios = **exatamente 4 slots**; tipos aceitos PDF/JPG/PNG; tamanho máximo **10 MB** por arquivo.
- CEP dispara preenchimento automático quando possível; o usuário pode completar ou corrigir o restante.
- Avanço entre etapas só com obrigatórios da etapa atual válidos.
- Dados em preenchimento **não** substituem um cadastro já salvo até a confirmação em R04.

---

## R04 — Revisar e salvar cadastro

### Quem usa

Usuário autenticado que concluiu (ou atualizou) as etapas de dados e está pronto para confirmar.

### Objetivo

Conferir o cadastro, aceitar a declaração de veracidade e persistir os dados.

### Comportamento esperado

1. O sistema apresenta o resumo das seções (empresa, endereço, representante, banco, documentos).
2. O usuário pode corrigir qualquer seção antes de confirmar; após a correção, retorna à revisão com os dados atualizados daquela seção.
3. Marca a declaração de veracidade.
4. Confirma o salvamento.
5. O cadastro é persistido e passa a existir como cadastro salvo.

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Declaração de veracidade não marcada | Não salva; bloqueia a confirmação até marcar. |
| Tentativa de salvar com seção incompleta (via edição na revisão) | Não conclui o salvamento até a seção estar válida. |
| Usuário abandona a revisão sem confirmar | Nada novo é persistido; se já existia cadastro salvo, ele permanece intacto. |
| Falha ao persistir | Mantém o usuário na revisão; cadastro não passa a constar como salvo (ou não substitui o salvo anterior). |

### Regras de negócio

- Salvamento definitivo ocorre **somente** após revisão, com declaração marcada.
- Correção de seção a partir da revisão reutiliza as mesmas validações de R03.
- Após salvar com sucesso, o estado padrão passa a ser cadastro salvo (não o estado sem cadastro).
- Dados persistidos refletem o que foi confirmado na revisão.

---

## R05 — Visualizar cadastro salvo

### Quem usa

Usuário autenticado com cadastro já persistido.

### Objetivo

Consultar o cadastro salvo por seção e o status relacionado a envios.

### Comportamento esperado

1. O sistema exibe os dados salvos agrupados por seção (empresa, endereço, representante, banco, documentos).
2. Indica o status de envio (ainda não enviado, ou informação de atualização/envio quando houver).
3. Disponibiliza o histórico de envios, inclusive o estado vazio quando ainda não houve envio.
4. A partir desse estado, o usuário pode acionar edição (R06), exclusão (R07) ou envio (R08).

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Sem sessão | Não exibe o cadastro; exige login. |
| Cadastro inexistente | Não apresenta visualização de cadastro salvo; apresenta o estado sem cadastro. |

### Regras de negócio

- A visualização reflete apenas o que foi persistido na última confirmação bem-sucedida (R04).
- Status de envio e histórico são independentes do conteúdo do cadastro: o cadastro pode existir sem nenhum envio.
- Histórico vazio deve ser explícito (sem envios registrados).

---

## R06 — Editar cadastro

### Quem usa

Usuário autenticado com cadastro já salvo.

### Objetivo

Corrigir ou completar o cadastro sem recomeçar do zero — por seção ou o cadastro inteiro.

### Comportamento esperado

**Atualização completa**

1. O usuário solicita atualização do cadastro.
2. Reabre o preenchimento para percorrer/atualizar os dados (mesmas etapas de R03).
3. Segue até a revisão (R04), confirma com declaração e salva.
4. O cadastro salvo passa a refletir os dados atualizados.

**Edição por seção**

1. O usuário solicita edição de uma seção (empresa, endereço, representante, banco ou documentos).
2. Abre o preenchimento da seção correspondente, com as mesmas validações de R03.
3. Após ajustar, segue para revisão (R04), marca a declaração e confirma.
4. O cadastro salvo permanece, com a seção atualizada.

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Mesmos erros de campo/arquivo do preenchimento | Mesmas regras de R03 (bloquear avanço, rejeitar arquivo inválido etc.). |
| Declaração não marcada na revisão | Não persiste a edição (mesma regra de R04). |
| Sair sem confirmar na revisão | Cadastro anterior permanece; alterações não confirmadas não substituem o salvo. |
| Sem sessão | Exige login; não aplica edição. |
| Sem cadastro salvo | Edição não está disponível (ver R02). |

### Regras de negócio

- Edição por seção e atualização completa reutilizam as **mesmas etapas** e validações do cadastro novo (R03) e o mesmo salvamento com declaração (R04).
- Persistência das mudanças só ocorre após confirmação na revisão (com declaração).
- Após editar/atualizar com sucesso, o usuário permanece no estado de cadastro salvo.
- Edição **não** remove o histórico de envios já registrados.

---

## R07 — Excluir cadastro

### Quem usa

Usuário autenticado com cadastro salvo.

### Objetivo

Remover completamente o cadastro (dados e documentos), com confirmação explícita.

### Comportamento esperado

1. O usuário solicita a exclusão total.
2. O sistema exige confirmação explícita, avisando que a remoção de dados e documentos é irreversível.
3. Após confirmar, o cadastro completo é removido.
4. O usuário volta ao estado sem cadastro; para cadastrar de novo, precisa iniciar um novo cadastro (R02).

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Usuário cancela a confirmação | Nada é apagado; permanece com o cadastro salvo. |
| Solicita exclusão sem confirmar | **Não apaga** — exclusão só ocorre após confirmação explícita. |
| Sem sessão | Não executa exclusão; exige login. |
| Sem cadastro salvo | Exclusão não está disponível. |
| Falha ao remover | Cadastro permanece; usuário continua no estado com cadastro salvo. |

### Regras de negócio

- Exclusão **nunca** é imediata: a confirmação explícita é passo obrigatório da v1.
- Confirmar remove **todo** o cadastro (dados + documentos) e leva ao estado sem cadastro.
- Cancelar ou fechar a confirmação deixa o cadastro intacto.
- Após exclusão bem-sucedida, ações de visualizar, editar, excluir e enviar deixam de estar disponíveis até existir novo cadastro salvo.

---

## R08 — Enviar cadastro por e-mail

### Quem usa

Usuário autenticado com cadastro salvo.

### Objetivo

Enviar o cadastro por e-mail para a equipe Zello e acompanhar o histórico de envios (incluindo quando ainda não houve nenhum).

### Comportamento esperado

1. O usuário consulta o histórico de envios (pode estar vazio).
2. Solicita o envio por e-mail.
3. O sistema dispara o envio do cadastro persistido para a equipe Zello.
4. O cadastro salvo permanece inalterado em conteúdo.
5. O envio bem-sucedido passa a constar no histórico.
6. Novos envios (reenvio) são permitidos; cada sucesso gera um novo registro no histórico.

### Se der errado

| Situação | Comportamento esperado |
| --- | --- |
| Tentativa de enviar sem cadastro salvo | Ação não disponível. |
| Falha no envio | Não registra sucesso no histórico; cadastro permanece intacto. |
| Sem sessão | Não envia; exige login. |

### Regras de negócio

- Enviar por e-mail **não remove** nem altera o conteúdo do cadastro salvo; só registra o envio.
- O histórico inclui o **estado vazio** explícito quando ainda não houve envios.
- Após envio bem-sucedido, o registro entra no histórico e o cadastro continua disponível.
- Reenvio é permitido; o histórico acumula os envios bem-sucedidos.
- O que é enviado é o cadastro **persistido** (última confirmação em R04), não um rascunho em edição.

---

## Fora do escopo

Referência curta — detalhe de telas e classificação completa no [mapeamento de fluxos](mapeamento-fluxos-prototipo.md):

| Classificação | Item |
| --- | --- |
| **Fica para depois** | Recuperação de senha — sem comportamento na v1. |
| **Sai** | Self-service de criar conta — acesso só por convite. |
| **Sai** | Checklist com 9 documentos — v1 usa os 4 slots obrigatórios. |

**Não entra neste documento** (tarefas seguintes): [Modelo do banco](https://app.clickup.com/t/86e42mf4n), endpoints e QA. Layout e copy permanecem no Figma.
