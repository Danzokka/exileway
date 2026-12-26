# wishlist Specification

## Purpose
Itens e melhorias que a pessoa quer, com motivo, ganho medido e preço informado.

## Requirements

### Requirement: Guardar de qualquer lugar
A pessoa SHALL poder guardar a partir de Comparar, Fila, assistente e guia seguido.

#### Scenario: Repetido
- **WHEN** o item já está na lista
- **THEN** o app abre o que existe

### Requirement: Ganho atual
Quando o personagem mudar ou algo for comprado, o app SHALL medir de novo os outros e MUST NOT somar ganhos.

#### Scenario: Comprou o anel
- **WHEN** a pessoa marca um anel como comprado
- **THEN** os outros ganhos são atualizados

### Requirement: Dá para comprar
O app SHALL avisar quando o total do stash cobrir o preço de um item.

#### Scenario: Stash antigo
- **WHEN** a contagem tem mais de um dia
- **THEN** o aviso diz a data da contagem
