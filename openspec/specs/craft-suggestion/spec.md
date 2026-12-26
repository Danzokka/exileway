# craft-suggestion Specification

## Purpose
Próximos passos de craft para o item sob o mouse, com ganho medido e preço das moedas.

## Requirements
### Requirement: Sugerir passos
Com o atalho de craft, o app SHALL mostrar um veredito, os próximos passos, o ganho de cada mod possível no personagem e o preço da moeda usada.

#### Scenario: Item com espaço
- **WHEN** o item ainda aceita mods
- **THEN** o cartão mostra os passos e o preço de cada um

### Requirement: Não inventar chance
O app MUST NOT afirmar a chance de um mod enquanto ela não for conhecida por uma fonte declarada.

#### Scenario: Chance desconhecida
- **WHEN** a pessoa pergunta a chance de acerto
- **THEN** o app diz que não a conhece
