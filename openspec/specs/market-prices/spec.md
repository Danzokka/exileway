# market-prices Specification

## Purpose
Preço, volume e variação dos itens empilháveis da liga do personagem.

## Requirements
### Requirement: Preços do câmbio
O app SHALL mostrar preço, volume do dia e variação de 7 dias dos itens empilháveis, com a liga, a fonte e a hora da leitura.

#### Scenario: Abrir um item
- **WHEN** a pessoa escolhe um item
- **THEN** vê o gráfico de 7 dias e o valor em divine, exalted e chaos

#### Scenario: Sem rede
- **WHEN** a fonte não responde e há preços guardados
- **THEN** o app usa os guardados e mostra de quando são

### Requirement: Sem preço de equipamento
O app MUST NOT consultar a API do trade nem apresentar preço de item raro como preço de mercado.

#### Scenario: Item raro
- **WHEN** a pessoa mede um item raro
- **THEN** o preço só aparece se ela o informar
