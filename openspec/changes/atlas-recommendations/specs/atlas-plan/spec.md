## ADDED Requirements

### Requirement: Escolher um objetivo
O app SHALL oferecer recomendações para progredir, juntar moeda, bosses e mecânicas, com a ordem dos pontos.

#### Scenario: Plano próprio
- **WHEN** a pessoa já tem um plano
- **THEN** a recomendação só o troca depois de confirmar, com Desfazer

### Requirement: Motivo, fonte e versão
Cada trecho SHALL ter o motivo, e cada recomendação SHALL dizer fonte e versão do jogo.

#### Scenario: Patch muda a árvore
- **WHEN** um ponto da recomendação deixou de existir
- **THEN** ela aparece como desatualizada e o ponto é retirado
