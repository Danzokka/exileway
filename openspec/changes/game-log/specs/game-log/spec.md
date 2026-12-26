## Purpose
Eventos do arquivo de log que o jogo escreve, lidos com permissão e guardados só no computador da pessoa.

## ADDED Requirements

### Requirement: Permissão antes de ler
O app MUST NOT abrir o log antes de a pessoa permitir, e SHALL dizer o que lê, o que guarda e como desligar.

#### Scenario: Primeira vez
- **WHEN** a pessoa ainda não respondeu
- **THEN** nenhum dado do log é lido

#### Scenario: Desligar
- **WHEN** a pessoa desliga a leitura
- **THEN** o app para de ler e oferece apagar o que guardou

### Requirement: Só os eventos usados
O app SHALL guardar nível, morte, área e trocas, e MUST NOT guardar nem enviar conversas.

#### Scenario: Sussurro
- **WHEN** uma linha traz conversa
- **THEN** ela é descartada, a não ser pelo sinal de pedido de compra, sem o texto

### Requirement: Achar o jogo
O app SHALL procurar a pasta do jogo na Steam e no cliente próprio, e a pessoa SHALL poder escolher outra.

#### Scenario: Pasta não encontrada
- **WHEN** o log não está nos lugares conhecidos
- **THEN** o app pede a pasta

### Requirement: Personagem certo
Um evento SHALL valer só para personagens da pessoa, porque o log também mostra o grupo.

#### Scenario: Alguém do grupo sobe de nível
- **WHEN** o log mostra outro jogador
- **THEN** o nível dele não é atribuído à pessoa
