# followed-guide Specification

## Purpose
O guia que a pessoa segue, lido dos arquivos do planner do jogo, comparado com o personagem.

## Requirements
### Requirement: Etapas do guia
O app SHALL mostrar as etapas do guia, a mais próxima do personagem e o que falta de passivas, gemas, itens e atributos.

#### Scenario: Etapa escolhida
- **WHEN** a pessoa abre uma etapa
- **THEN** vê o que falta e o dano da árvore daquela etapa com o próprio equipamento

#### Scenario: Sem guia
- **WHEN** não há arquivo do planner
- **THEN** a tela mostra como baixar um
