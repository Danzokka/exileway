# fight-damage Specification

## Purpose
Dano da skill principal numa luta descrita pela pessoa, medido pelo motor do Path of Building.

## Requirements
### Requirement: Descrever a luta
A pessoa SHALL poder escolher alvo, distância, tempo batendo, acertos por uso e condições ativas, e o app SHALL mostrar o resultado ao lado do DPS do Path of Building.

#### Scenario: Ligar uma condição
- **WHEN** a pessoa liga uma condição
- **THEN** o dano muda pelo ganho medido, não por estimativa

### Requirement: Dizer o que é medido
O app SHALL dizer que a conta é do motor do Path of Building e SHALL avisar quando a mana não sustenta a luta.

#### Scenario: Mana acaba
- **WHEN** a skill gasta mais mana do que recupera
- **THEN** a tela mostra em quantos segundos a mana acaba sem frasco
