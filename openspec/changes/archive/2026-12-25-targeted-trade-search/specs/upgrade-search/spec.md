## ADDED Requirements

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
Com um orçamento, a fila SHALL mostrar a melhor combinação encontrada que cabe nele, medida em conjunto, e SHALL dizer que o preço dos itens é o informado pela pessoa.

#### Scenario: Item sem preço
- **WHEN** um item da fila não tem preço
- **THEN** ele fica fora da combinação e o app diz isso
