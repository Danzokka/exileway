## Purpose
Etiquetas e notas que a pessoa põe nos itens que o app já conhece.

## ADDED Requirements

### Requirement: Etiquetar
A pessoa SHALL poder pôr etiquetas e uma nota num item ou numa pilha e filtrar por elas.

#### Scenario: Guardar
- **WHEN** a pessoa etiqueta uma pilha como "guardar"
- **THEN** ela sai das sugestões de venda

### Requirement: Mesmo item depois
Ao medir de novo, o app SHALL reconhecer o item sem mudança. Se ele mudou, SHALL perguntar se é o mesmo.

#### Scenario: Depois do craft
- **WHEN** o item medido parece com um etiquetado
- **THEN** o app oferece levar a etiqueta
