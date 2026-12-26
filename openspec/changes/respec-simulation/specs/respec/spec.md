## Purpose
Caminho entre o personagem e o build desejado, com custo e força em cada passo.

## ADDED Requirements

### Requirement: Plano da troca
O app SHALL mostrar pontos a tirar e a pôr, gemas, itens e atributos que faltam.

#### Scenario: Falta atributo
- **WHEN** o build pede inteligência que o personagem não tem
- **THEN** o passo que trava aparece antes do gasto

### Requirement: Passos seguros
O app SHALL medir DPS e defesas em cada etapa e ordenar para evitar quedas, com a árvore sempre válida.

#### Scenario: Queda inevitável
- **WHEN** não há ordem sem queda
- **THEN** o app mostra onde ela é maior

### Requirement: Custo em ouro
O custo SHALL aparecer só quando a fórmula tiver fonte; sem ela, o app SHALL mostrar a quantidade de pontos.

#### Scenario: Sem fórmula
- **WHEN** a fórmula não foi confirmada
- **THEN** a tela mostra os pontos e diz que o custo está no jogo
