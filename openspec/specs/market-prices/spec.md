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

### Requirement: Converter
A pessoa SHALL poder converter uma quantidade de um item em outro, com a hora do preço à vista.

#### Scenario: Gemas em divine
- **WHEN** a pessoa pede 20 Uncut Skill Gem (Level 18) em divine
- **THEN** vê o total e o preço de cada uma

### Requirement: Favoritos e destaques
A pessoa SHALL poder favoritar itens, e o app SHALL listar as maiores altas e quedas sem incluir itens de pouco volume.

#### Scenario: Item raro que dobrou
- **WHEN** um item com pouca negociação dobrou de preço
- **THEN** ele não aparece nos destaques

### Requirement: Confiança do preço
O app SHALL avisar quando o volume for baixo demais para confiar no preço.

#### Scenario: Pouco volume
- **WHEN** o item teve pouca negociação no dia
- **THEN** o preço aparece com o aviso, também no Stash

### Requirement: Histórico próprio
O app SHALL guardar um preço por dia dos favoritos e do que está no stash, e SHALL separar ligas.

#### Scenario: Liga nova
- **WHEN** a liga muda
- **THEN** o gráfico começa de novo e o antigo continua consultável
