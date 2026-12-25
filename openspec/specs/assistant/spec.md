# assistant Specification

## Purpose
Conversa com o agente de IA da própria pessoa, com as contas feitas pelo app.

## Requirements
### Requirement: Agente da pessoa
O app SHALL usar o agente já instalado e logado pela pessoa, SHALL deixar escolher o agente e o modelo e MUST NOT pedir nem guardar chave de API.

#### Scenario: Nenhum agente
- **WHEN** não há agente instalado
- **THEN** o painel explica como instalar e o resto do app funciona

### Requirement: Números medidos
DPS e defesa citados SHALL vir de uma medição feita durante a resposta, visível na conversa.

#### Scenario: Pergunta de dano
- **WHEN** a pessoa pergunta o ganho de uma troca
- **THEN** a resposta mostra o teste que gerou o número

### Requirement: Mudança só com aprovação
Uma mudança sugerida SHALL aparecer como cartão medido e só SHALL entrar no E se depois de aprovada.

#### Scenario: Descartar
- **WHEN** a pessoa descarta o cartão
- **THEN** nada muda
