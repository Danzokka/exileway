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
- **THEN** a tela mostra como baixar um e deixa enviar os arquivos

### Requirement: Enviar o guia pelo app
O app SHALL aceitar os arquivos do planner escolhidos pela pessoa, sem depender da pasta do jogo, e passar a seguir esse guia.

#### Scenario: Várias etapas
- **WHEN** a pessoa envia os arquivos de um guia de uma vez
- **THEN** eles viram as etapas de um guia só, e o app mede cada uma

#### Scenario: Arquivo errado
- **WHEN** um dos arquivos não é um guia
- **THEN** o app diz qual é e não guarda nenhum
