## Purpose
Registro do que entrou e saiu, com a origem e o valor no dia.

## ADDED Requirements

### Requirement: Ganho da sessão
O app SHALL comparar duas contagens das mesmas abas e mostrar o que entrou, o que saiu, o valor e divines por hora.

#### Scenario: Aba não contada no fim
- **WHEN** uma aba só foi contada no começo
- **THEN** ela fica fora da conta e o app diz isso

#### Scenario: Preço mudou
- **WHEN** o preço de um item subiu durante a sessão
- **THEN** a variação de preço aparece separada do que foi ganho

### Requirement: Livro-caixa
Cada lançamento SHALL ter data, valor na cotação do dia e categoria, e a pessoa SHALL confirmar a categoria quando o app não souber.

#### Scenario: Origem desconhecida
- **WHEN** entraram 3 divines sem explicação
- **THEN** o app pergunta se foi farm, venda ou outro

#### Scenario: Exportar
- **WHEN** a pessoa exporta
- **THEN** recebe um CSV
