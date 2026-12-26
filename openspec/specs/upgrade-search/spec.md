# upgrade-search Specification

## Purpose
O que mais melhora o personagem e como procurar isso no site do trade.

## Requirements

### Requirement: Pedir uma peça ao assistente
Em "Trocar uma peça", o app SHALL deixar a pessoa pedir ao assistente uma peça para o espaço escolhido, com preço mínimo e máximo opcionais. O app MUST NOT consultar anúncios do trade: a resposta traz a busca para a pessoa abrir.

#### Scenario: Faixa de preço
- **WHEN** a pessoa informa mínimo, máximo e moeda e pede a peça
- **THEN** o assistente recebe o espaço e a faixa, e a busca do trade sai com os dois limites

#### Scenario: Do teto ao acessível
- **WHEN** o assistente responde
- **THEN** mostra a melhor peça possível, com o ganho de DPS, e versões mais simples, cada uma com o DPS que perde em relação ao teto

#### Scenario: Preço do teto
- **WHEN** a pessoa quer saber quanto custa a melhor peça
- **THEN** a busca do teto abre sem limite de preço, e o app não afirma preço de item raro

#### Scenario: Faixa inválida
- **WHEN** o mínimo é maior que o máximo ou o valor não é um número
- **THEN** o app diz o que corrigir e não envia a pergunta

### Requirement: Fila de melhorias
O app SHALL juntar as melhorias medidas e os itens copiados numa fila ordenada por ganho em DPS, vida efetiva ou os dois.

#### Scenario: Troca com perda
- **WHEN** um item sobe o dano e derruba a defesa
- **THEN** a fila mostra os dois efeitos

### Requirement: Busca com pesos
Para um espaço do equipamento, o app SHALL medir cada mod possível e montar um link do trade com esses pesos. O app MUST NOT executar a busca.

#### Scenario: Medir um espaço
- **WHEN** a pessoa escolhe o espaço, o objetivo e o preço máximo
- **THEN** recebe os mods em ordem de ganho e um link que ela mesma abre

### Requirement: Mod obrigatório
A pessoa SHALL poder marcar mods como obrigatórios, e a busca SHALL exigir todos eles.

#### Scenario: Movement speed nas botas
- **WHEN** a pessoa marca movement speed como obrigatório
- **THEN** o link do trade só traz botas com esse mod

### Requirement: Jewels
O app SHALL medir jewels nos encaixes que o personagem tem.

#### Scenario: Sem encaixe livre
- **WHEN** todos os encaixes estão ocupados
- **THEN** a comparação é com o jewel que menos contribui

### Requirement: Conjunto
A pessoa SHALL poder medir várias peças ao mesmo tempo, e o app MUST NOT somar ganhos medidos em separado.

#### Scenario: Luvas e anel
- **WHEN** a pessoa junta duas peças
- **THEN** o ganho mostrado é o do personagem com as duas

### Requirement: Orçamento
Com um orçamento, a fila SHALL mostrar a melhor combinação encontrada que cabe nele, medida em conjunto, e SHALL dizer que o preço dos itens é o informado pela pessoa. Até a pessoa digitar, o orçamento SHALL vir das moedas contadas no stash, com a origem dita na tela.

#### Scenario: Item sem preço
- **WHEN** um item da fila não tem preço
- **THEN** ele fica fora da combinação e o app diz isso
