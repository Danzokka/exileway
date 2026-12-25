## ADDED Requirements

### Requirement: Texto de fora como texto
Nome e mod que chegam à tela, vindos do jogo, de arquivo ou da rede, SHALL aparecer como chegaram e MUST NOT ser interpretados como marcação.

#### Scenario: Mod com sinal de menor
- **WHEN** um mod contém `<b>`
- **THEN** a tela mostra os caracteres como texto
