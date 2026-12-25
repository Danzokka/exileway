## ADDED Requirements

### Requirement: Texto de fora como texto
Nome e mod vindos do jogo, de arquivo ou da rede SHALL aparecer inteiros e MUST NOT ser interpretados como marcação.

#### Scenario: Mod com sinal de menor
- **WHEN** um mod contém `<b>`
- **THEN** a tela mostra os caracteres como texto
