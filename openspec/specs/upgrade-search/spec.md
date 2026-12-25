# upgrade-search Specification

## Purpose
O que mais melhora o personagem e como procurar isso no site do trade.

## Requirements
### Requirement: Fila de melhorias
O app SHALL juntar as melhorias medidas e os itens copiados numa fila ordenada por ganho em DPS, vida efetiva ou os dois.

#### Scenario: Troca com perda
- **WHEN** um item sobe o dano e derruba a defesa
- **THEN** a fila mostra os dois efeitos

### Requirement: Busca com pesos
Para um espaço do equipamento, o app SHALL medir cada mod possível e montar um link do trade com esses pesos. O app MUST NOT executar a busca.

#### Scenario: Medir um espaço
- **WHEN** a pessoa escolhe o espaço, o objetivo e o preço máximo
- **THEN** recebe os mods em ordem de ganho e um link que ela mesma abre
