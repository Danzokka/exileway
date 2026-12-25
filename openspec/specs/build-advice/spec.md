# build-advice Specification

## Purpose
Melhorias que o app sugere para qualquer personagem, separando o que foi medido do que é regra do jogo anotada.

## Requirements

### Requirement: Conselho sem depender da skill
As melhorias medidas SHALL sair do personagem carregado. Uma nota SHALL aparecer só quando a condição dela valer no personagem.

#### Scenario: Outra classe
- **WHEN** a pessoa carrega um personagem de outra classe
- **THEN** as melhorias medidas aparecem e nenhuma nota de outra skill é mostrada

#### Scenario: Skill sem notas
- **WHEN** não há nota para a skill principal
- **THEN** a tela mostra só o que foi medido, sem espaço vazio

### Requirement: Nota com fonte e versão
Cada nota SHALL ter fonte e versão do jogo, e SHALL aparecer separada do que foi medido.

#### Scenario: Patch novo
- **WHEN** a nota é de uma versão anterior do jogo
- **THEN** ela aparece marcada como não conferida nesta versão
