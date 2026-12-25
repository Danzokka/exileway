## Purpose
Idioma em que o app fala com a pessoa.

## ADDED Requirements

### Requirement: Escolha do idioma
O app SHALL usar o idioma do Windows, com inglês quando não houver tradução, e a pessoa SHALL poder trocar sem reinstalar.

#### Scenario: Trocar
- **WHEN** a pessoa escolhe inglês
- **THEN** telas, overlay, avisos e formatos de número e data mudam

### Requirement: Nada sem tradução
Todo texto SHALL existir nos dois idiomas, e o CI SHALL recusar texto faltando.

#### Scenario: Texto novo
- **WHEN** uma mudança inclui texto só em português
- **THEN** o CI aponta a chave

### Requirement: Termos do jogo
Nomes de itens, skills e mods SHALL ficar como no jogo em inglês.

#### Scenario: Item em português no jogo
- **WHEN** o jogo está em português
- **THEN** o app explica que precisa do texto em inglês ou reconhece o idioma
