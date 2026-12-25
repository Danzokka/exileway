# interface Specification

## Purpose
Regras que valem para toda tela do app e do overlay.

## Requirements

### Requirement: Sem controles nativos
Select, menu, dica, diálogo, campo longo e barra de rolagem SHALL usar os componentes do app. O app MUST NOT usar `alert`, `confirm`, `prompt` nem o atributo `title`.

#### Scenario: Escolher uma opção
- **WHEN** a pessoa abre uma lista de opções
- **THEN** a lista é a do app e funciona por teclado

### Requirement: Aproveitar a janela
Em janela maximizada, as telas SHALL usar a largura inteira, e a tela Personagem SHALL usar também a altura inteira.

#### Scenario: Janela de 1920 px
- **WHEN** a pessoa maximiza o app
- **THEN** os painéis se distribuem em até três colunas

#### Scenario: Janela estreita
- **WHEN** a janela tem 900 px
- **THEN** o conteúdo se reorganiza sem rolagem lateral

### Requirement: Movimento reduzido
O app SHALL respeitar a preferência do sistema por menos movimento.

#### Scenario: Preferência ligada
- **WHEN** o sistema pede menos movimento
- **THEN** as animações deixam de rodar

### Requirement: Texto de fora como texto
Nome e mod que chegam à tela, vindos do jogo, de arquivo ou da rede, SHALL aparecer como chegaram e MUST NOT ser interpretados como marcação.

#### Scenario: Mod com sinal de menor
- **WHEN** um mod contém `<b>`
- **THEN** a tela mostra os caracteres como texto
