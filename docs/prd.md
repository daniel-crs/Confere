# PRD — Confere v1

Fluxos e telas: [docs/mapeamento-fluxos-prototipo.md](mapeamento-fluxos-prototipo.md) (Mobile `5:93`)  
Regras testáveis: [docs/documento-requisitos.md](documento-requisitos.md)  
Contrato HTTP: [docs/documentacao-endpoints.md](documentacao-endpoints.md)  
Modelo relacional (persistência já decidida): [docs/modelo-banco.md](modelo-banco.md)  
Protótipo: [Figma](https://www.figma.com/design/PZ5G58KjTlTGkCCyPaF2AV/Untitled?node-id=0-1)  
Tarefa: [PRD da v1](https://app.clickup.com/t/86e42nn5w)

Este documento é a entrada de produto da v1: problema, usuário, escopo, jornadas, critérios de aceite e o que fica de fora. O inventário de telas fica no mapeamento, o detalhe de campo e de erro fica no documento de requisitos, e o corpo de cada rota fica no contrato HTTP. A leitura de telas já está feita. A adequação desktop é a tarefa [Adequar a versão desktop do protótipo ao padrão do mobile](https://app.clickup.com/t/86e42mh5n) e não muda o comportamento da v1. O Figma só entra quando alguma decisão de produto não estiver no mapeamento.

## Problema e objetivo

A pessoa convidada precisa registrar a pessoa jurídica e enviar esse cadastro à equipe Zello.

O objetivo da v1 é esse caminho fechado: autenticar, preencher, revisar e salvar, e então consultar, corrigir, excluir ou enviar o cadastro.

## Usuário

Conta já criada por convite, com e-mail e senha. Não há self-service para criar conta.

## Escopo da versão 1

Na primeira versão, o usuário convidado autentica com e-mail e senha, inicia e preenche o cadastro da pessoa jurídica em etapas, revisa e salva, depois visualiza, edita, exclui ou envia o cadastro por e-mail.

## Jornadas

Três caminhos. O desenho de cada um, tela a tela, está no mapeamento; aqui fica só o resultado que a pessoa percebe.

### Primeiro cadastro

A pessoa entra, vê que ainda não tem cadastro, percorre empresa, endereço, representante, banco e os 4 documentos, confere o resumo, marca a declaração de veracidade e confirma. O cadastro passa a existir e a Home mostra o que foi salvo.

Antes dessa confirmação, nada fica no servidor. **Voltar** no formulário retorna à etapa anterior. Na revisão, **Voltar ao painel** volta à Home sem gravar.

Diagrama: seção **Fluxo inicial (primeiro cadastro)** do [mapeamento](mapeamento-fluxos-prototipo.md).

### Cadastro já salvo

Depois do login, a Home abre direto no cadastro da última confirmação, com as seções, o status de envio e o histórico. Dali a pessoa atualiza o cadastro inteiro, edita uma seção, pede a exclusão ou envia por e-mail. Edição e atualização só substituem o salvo depois de uma nova revisão com declaração. O envio permanece na mesma Home.

Diagrama: seção **Fluxo com dados (cadastro já salvo)** do [mapeamento](mapeamento-fluxos-prototipo.md).

### Exclusão com confirmação

**Excluir tudo** abre a confirmação e avisa que dados e documentos saem de forma irreversível. Cancelar mantém o cadastro. Confirmar remove dados, documentos e histórico de envios e devolve a Home vazia. A conta continua. A modal ainda não é um frame do Figma; o mapeamento a inclui como passo obrigatório da v1.

Diagrama: seção **Fluxo de exclusão (com confirmação)** do [mapeamento](mapeamento-fluxos-prototipo.md).

## Capacidades

Cada capacidade tem o objetivo e o que se observa no caminho feliz e nas falhas que bloqueiam. Campo, formato e mensagem de erro estão em [R01–R08](documento-requisitos.md).

### R01 — Autenticar usuário convidado

**Objetivo.** Autenticar a conta convidada com e-mail e senha e liberar o acesso.

| | Critério |
| --- | --- |
| Caminho feliz | E-mail e senha válidos abrem a sessão. Sem cadastro salvo, a Home fica vazia; com cadastro salvo, a Home mostra o cadastro. |
| Bloqueia | E-mail ou senha vazios, ou e-mail em formato inválido, não autenticam. Credencial que não confere não autentica e não revela se a conta existe. Sessão ausente ou expirada devolve a pessoa ao login. |

### R02 — Iniciar cadastro PJ

**Objetivo.** Mostrar que ainda não há cadastro e permitir começar o preenchimento.

| | Critério |
| --- | --- |
| Caminho feliz | A Home vazia lista os 4 documentos obrigatórios e **Iniciar cadastro** abre os dados da empresa. |
| Bloqueia | Sem sessão, o estado autenticado não abre. Se já existe cadastro, a Home mostra o cadastro salvo. Sem cadastro salvo, visualizar, editar, excluir e enviar ficam indisponíveis. |

### R03 — Preencher cadastro em etapas

**Objetivo.** Coletar ou corrigir os dados da pessoa jurídica por etapas, validando antes de avançar.

| | Critério |
| --- | --- |
| Caminho feliz | A ordem é empresa, endereço, representante, banco e documentos. A etapa válida avança; **Voltar** retorna à anterior. CEP com retorno preenche o endereço; CEP sem retorno deixa o preenchimento manual. PIX pode ficar em branco. |
| Bloqueia | Obrigatório vazio ou formato inválido segura a etapa. Sem a foto 3×4, o representante não avança. Arquivo que não é PDF, JPG ou PNG, ou que passa de 10 MB, não conta. Faltar um dos 4 documentos segura a etapa de documentos. |

### R04 — Revisar e salvar cadastro

**Objetivo.** Conferir o cadastro, aceitar a declaração de veracidade e persistir.

| | Critério |
| --- | --- |
| Caminho feliz | A revisão mostra as seções. Corrigir uma seção devolve à revisão com aquela seção atualizada. Com a declaração marcada, confirmar grava o cadastro e leva à Home com cadastro. |
| Bloqueia | Sem a declaração, não salva. Seção incompleta não conclui. Sair sem confirmar não grava nada novo; se já havia cadastro, ele permanece. Falha ao persistir não substitui o salvo. |

### R05 — Visualizar cadastro salvo

**Objetivo.** Consultar o cadastro da última confirmação e o status de envio.

| | Critério |
| --- | --- |
| Caminho feliz | A Home mostra empresa, endereço, representante, banco e documentos como foram confirmados, o status de envio e o histórico. Histórico vazio é explícito. O download alcança só os arquivos do próprio cadastro. |
| Bloqueia | Sem sessão, o cadastro não aparece. Sem cadastro salvo, a Home volta ao estado vazio. |

### R06 — Editar cadastro

**Objetivo.** Corrigir uma seção ou o cadastro inteiro sem apagar o histórico de envios.

| | Critério |
| --- | --- |
| Caminho feliz | Edição por seção e atualização completa usam as mesmas etapas e a mesma revisão. Depois da nova declaração, o salvo passa a ser o que foi confirmado e o histórico de envios continua. Arquivo omitido permanece. |
| Bloqueia | Sair sem confirmar mantém o anterior. Declaração ausente não persiste a edição. Sem cadastro salvo, a edição não está disponível. |

### R07 — Excluir cadastro

**Objetivo.** Remover o cadastro inteiro somente depois de confirmação explícita.

| | Critério |
| --- | --- |
| Caminho feliz | Confirmar remove dados, documentos e histórico e devolve a Home vazia. A conta permanece; um cadastro novo começa do zero. |
| Bloqueia | Cancelar ou fechar a confirmação não apaga. Falha na remoção mantém o cadastro. Sem cadastro salvo, a exclusão não está disponível. |

### R08 — Enviar cadastro por e-mail

**Objetivo.** Enviar o cadastro persistido à equipe Zello e acumular o histórico de envios.

| | Critério |
| --- | --- |
| Caminho feliz | O sucesso registra uma linha no histórico e não altera o conteúdo salvo. Cada reenvio acrescenta outra linha. |
| Bloqueia | Sem cadastro salvo, não há envio. Falha de envio não entra no histórico. O que sai é a última confirmação, não um preenchimento ainda aberto. |

## Regras que atravessam as capacidades

| Regra | Efeito |
| --- | --- |
| Um cadastro por usuário | A conta tem no máximo um cadastro salvo. O segundo salvamento é edição, não um cadastro novo. |
| Nada persiste antes da revisão | O preenchimento fica no cliente até a declaração marcada e a confirmação. |
| Exatamente 4 documentos | Cartão CNPJ, comprovante de endereço da empresa, identidade do representante e comprovante bancário. PDF, JPG ou PNG, até 10 MB cada. |
| PIX opcional | Banco, agência, conta com dígito e tipo de conta são obrigatórios. Tipo e chave PIX entram juntos ou ficam de fora. |
| Edição não apaga histórico | Trocar o cadastro salvo conserva os envios já registrados. |
| Exclusão só após confirmação | Sem o passo explícito, nada é removido. Confirmar apaga cadastro, arquivos e envios, e mantém a conta. |
| Envio não altera o conteúdo | O e-mail lê o cadastro salvo e só acrescenta o registro do sucesso. |
| CNPJ e CPF únicos | O mesmo CNPJ ou o mesmo CPF não se repete em outro cadastro. |

## Apoio de implementação

Qual rota cumpre qual capacidade. Entrada, saída e erros estão no [contrato](documentacao-endpoints.md); aqui não há corpo de requisição.

| Capacidade | Rota |
| --- | --- |
| R01 | `POST /v1/auth/login` |
| R02 | `GET /v1/registrations/me` — ausência de cadastro é a Home vazia. A checklist dos 4 documentos não é rota. |
| R03 | `GET /v1/postal-codes/{postal_code}` — CEP sem retorno deixa o endereço manual. O restante das etapas vale na gravação. |
| R04 | `POST /v1/registrations` |
| R05 | `GET /v1/registrations/me`, `GET /v1/files/{id}`, `GET /v1/registrations/me/email-sends` |
| R06 | `PUT /v1/registrations/me` |
| R07 | `DELETE /v1/registrations/me` |
| R08 | `POST /v1/registrations/me/email-sends` |

O modelo em [docs/modelo-banco.md](modelo-banco.md) já fixa onde isso persiste: um cadastro confirmado por usuário, quatro documentos, arquivos e histórico só de envios bem-sucedidos. Exclusão remove cadastro, arquivos e envios e deixa a conta.

## Fora de escopo

| Item | Situação na v1 |
| --- | --- |
| Recuperar senha | Sem comportamento. O link pode aparecer no protótipo; a v1 não o cumpre. |
| Criar conta | Acesso só por convite. |
| Checklist de 9 documentos | A v1 usa os 4 slots da etapa Documentos. |
| Rascunho no servidor | Só existe cadastro confirmado. |
| Logout e renovação de sessão | Sem ação de sair nem de renovar o acesso. Sessão ausente pede login de novo. |

## Premissas em aberto

Sem resposta inventada. Enquanto estes pontos não forem fechados, a v1 segue o que as fontes já dizem.

| Premissa | O que já vale | O que este PRD não decide |
| --- | --- | --- |
| Prazo do token | Sessão ausente ou expirada devolve ao login. | A duração não está publicada. |
| Destinatário do e-mail | O envio vai à equipe Zello. | O endereço é configuração do servidor. O exemplo no contrato ilustra o campo; não é o destinatário real. |
| Convite | A conta já existe no login. | O convite nasce fora da API. |
| Contrato HTTP | As rotas acima apontam para [docs/documentacao-endpoints.md](documentacao-endpoints.md). | A tarefa [Documentação dos endpoints](https://app.clickup.com/t/86e42mf4p) ainda está em review. O contrato pode ser ajustado antes de ser aceito. |

## Rastreio

Capacidade, fluxo no mapeamento e endpoint no contrato.

| Capacidade | Fluxo | Endpoint |
| --- | --- | --- |
| R01 Autenticar | Login → Home vazia ou Home com cadastro | `POST /v1/auth/login` |
| R02 Iniciar | Home vazia → Dados da empresa | Nenhum salvamento. A Home vazia é a ausência de cadastro em `GET /v1/registrations/me` |
| R03 Preencher | Etapas de empresa, endereço, representante, banco e documentos | `GET /v1/postal-codes/{postal_code}`; o agregado vale em `POST /v1/registrations` e `PUT /v1/registrations/me` |
| R04 Salvar | Revisão → Home com cadastro | `POST /v1/registrations` |
| R05 Visualizar | Home com cadastro, seções, status e histórico | `GET /v1/registrations/me`, `GET /v1/files/{id}`, `GET /v1/registrations/me/email-sends` |
| R06 Editar | Editar seção ou atualizar dados → revisão → Home com cadastro | `PUT /v1/registrations/me` |
| R07 Excluir | Excluir tudo → confirmação → Home vazia | `DELETE /v1/registrations/me` |
| R08 Enviar | Enviar por e-mail, sem sair da Home | `POST /v1/registrations/me/email-sends` |
