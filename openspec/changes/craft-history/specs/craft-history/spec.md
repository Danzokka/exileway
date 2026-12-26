## Purpose
Sequência de estados de um item durante o craft, com efeito e custo.

## ADDED Requirements

### Requirement: Antes e depois
Ao medir de novo o mesmo item, o app SHALL destacar mods que entraram, saíram ou mudaram, o novo nível exigido e a diferença no personagem.

#### Scenario: Mod trocado
- **WHEN** um mod saiu e outro entrou
- **THEN** os dois aparecem com marca de saída e entrada, não só por cor

### Requirement: Custo da sequência
O app SHALL somar o custo dos passos com o preço do dia, e a pessoa SHALL poder corrigir a moeda usada.

#### Scenario: Moeda incerta
- **WHEN** mais de uma moeda explica a mudança
- **THEN** o app pergunta qual foi
