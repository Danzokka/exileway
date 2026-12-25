## ADDED Requirements

### Requirement: Escolher um objetivo
O app SHALL oferecer recomendações para progredir, juntar moeda, bosses e mecânicas, com a ordem dos pontos.

#### Scenario: Plano próprio
- **WHEN** a pessoa já tem um plano
- **THEN** a recomendação só o troca depois de confirmar, com Desfazer

#### Scenario: Objetivo de outra árvore
- **WHEN** a pessoa escolhe um objetivo de outra árvore do atlas
- **THEN** a tela abre essa árvore com a recomendação ao lado

### Requirement: Motivo, fonte e versão
Cada trecho SHALL ter o motivo e as fontes lidas que o sustentam, e cada recomendação SHALL dizer a versão do jogo e a data em que as fontes foram lidas.

#### Scenario: Patch muda a árvore
- **WHEN** um ponto da recomendação deixou de existir
- **THEN** ela aparece como desatualizada e o ponto é retirado

#### Scenario: Uma fonte só
- **WHEN** só uma fonte sustenta o trecho
- **THEN** a tela diz que é uma fonte só

#### Scenario: Fonte não lida
- **WHEN** um trecho cita um vídeo do qual só o título foi conferido
- **THEN** o teste do projeto recusa a recomendação
