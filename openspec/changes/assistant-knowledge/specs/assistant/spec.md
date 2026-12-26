## ADDED Requirements

### Requirement: Dados do app
O assistente SHALL poder consultar o stash contado, os builds guardados e o histórico do personagem, dizendo a data de cada dado.

#### Scenario: Comprar com o que tem
- **WHEN** a pessoa pergunta o que comprar com o que tem
- **THEN** a resposta usa o total do stash e a data da contagem

#### Scenario: Stash vazio
- **WHEN** nada foi contado
- **THEN** o assistente diz isso e explica como contar

### Requirement: Compartilhamento visível
O app SHALL mostrar quais dados foram usados na resposta e SHALL deixar desligar cada um.

#### Scenario: Stash desligado
- **WHEN** a pessoa desliga o stash
- **THEN** o assistente não o recebe e responde sem ele
