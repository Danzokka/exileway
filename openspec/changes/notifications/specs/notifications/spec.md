## Purpose
Avisos que chegam à pessoa na ilha ou pelo Windows, um tipo por vez e sob controle dela.

## ADDED Requirements

### Requirement: Aviso no lugar certo
Com a janela na frente, o aviso SHALL aparecer na ilha; em segundo plano, SHALL ir para o Windows. O mesmo aviso MUST NOT aparecer nos dois.

#### Scenario: Jogando
- **WHEN** um pedido de compra chega com o app em segundo plano
- **THEN** o Windows mostra o aviso com som, sem tirar o foco do jogo

### Requirement: Controle por tipo
Pedido de compra, troca aceita, preço alvo e versão nova SHALL ligar e desligar sozinhos, com som e volume.

#### Scenario: Silenciar
- **WHEN** a pessoa silencia por uma hora
- **THEN** nenhum som toca e os avisos ficam na lista

### Requirement: Avisos juntos
Avisos do mesmo tipo em sequência SHALL virar um só, com a contagem.

#### Scenario: Cinco pedidos
- **WHEN** chegam cinco pedidos em um minuto
- **THEN** a pessoa vê um aviso com o número

### Requirement: Preço alvo
A pessoa SHALL poder definir um preço alvo num favorito e receber um aviso quando ele for cruzado.

#### Scenario: Preço oscila
- **WHEN** o preço cruza o alvo várias vezes no dia
- **THEN** só o primeiro cruzamento avisa
