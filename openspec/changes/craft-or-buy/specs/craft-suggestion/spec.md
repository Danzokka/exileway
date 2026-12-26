## ADDED Requirements

### Requirement: Comparar com comprar
O app SHALL comparar o custo da rota com o preço que a pessoa informar para o item pronto e SHALL oferecer a busca no trade.

#### Scenario: Chance desconhecida
- **WHEN** a rota tem um passo de sorte
- **THEN** a pessoa informa quantas tentativas quer pagar e o custo aparece por tentativa

### Requirement: Fixar a rota
A pessoa SHALL poder fixar uma rota, e a cada novo aperto o app SHALL dizer em que passo o item está.

#### Scenario: Item saiu da rota
- **WHEN** o resultado não serve para o próximo passo
- **THEN** o cartão diz isso e sugere outra rota ou parar

### Requirement: Quando parar
Cada rota SHALL dizer o ponto de parada e o que se perde em cada passo arriscado.

#### Scenario: Passo destrutivo
- **WHEN** a moeda pode remover um mod bom
- **THEN** o cartão avisa antes
