## Purpose
Informação curta sobre a área em que a pessoa está, e notas dela sobre o atlas.

## ADDED Requirements

### Requirement: Área atual
A pedido da pessoa, o overlay SHALL mostrar recompensa permanente, regra ou mecânica da área, com fonte e versão.

#### Scenario: Já feita
- **WHEN** a pessoa marcou a recompensa como feita
- **THEN** ela não aparece de novo

#### Scenario: Sem informação
- **WHEN** a área não tem nada anotado
- **THEN** o overlay diz isso em uma linha

### Requirement: Notas do atlas
A pessoa SHALL poder guardar notas e conjuntos de tablets por mapa ou objetivo.

#### Scenario: Buscar nota
- **WHEN** a pessoa procura um mapa
- **THEN** encontra a nota pelo nome
