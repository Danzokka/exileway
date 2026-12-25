# character-history Specification

## Purpose
Versões do personagem ao longo do tempo, com o que mudou e o efeito nos números.

## Requirements

### Requirement: Guardar versões
O app SHALL guardar uma versão a cada save que muda o personagem, com data e principais números.

#### Scenario: Save igual
- **WHEN** a pessoa salva sem mudar nada
- **THEN** nenhuma versão nova é criada

### Requirement: Comparar datas
O app SHALL mostrar o que mudou em itens, gemas e passivas entre duas versões e a diferença em DPS e defesas.

#### Scenario: Antes e depois
- **WHEN** a pessoa escolhe duas datas
- **THEN** vê as trocas e os dois conjuntos de números

### Requirement: Números comparáveis
Versões medidas por motores diferentes SHALL ser medidas de novo ou aparecer marcadas.

#### Scenario: Motor novo
- **WHEN** o Path of Building foi atualizado entre as versões
- **THEN** a tela não mostra a diferença como se fosse só do personagem
