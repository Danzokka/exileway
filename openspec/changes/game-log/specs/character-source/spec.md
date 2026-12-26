## ADDED Requirements

### Requirement: Save atrasado
Com a leitura do log ligada, o app SHALL avisar quando o nível no jogo for maior que o do save, com os dois números e o caminho para atualizar. O app MUST NOT trocar só o nível e apresentar o personagem como atual.

#### Scenario: Nível 90 com save 85
- **WHEN** o log diz nível 90 e o save é do 85
- **THEN** o app mostra "No jogo: 90. No save: 85" e o botão Atualizar

#### Scenario: Save novo
- **WHEN** a pessoa salva o personagem atual
- **THEN** o aviso some
