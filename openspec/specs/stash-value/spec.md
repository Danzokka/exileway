# stash-value Specification

## Purpose
Quanto vale o que a pessoa tem guardado, contado por ela, pilha por pilha.

## Requirements
### Requirement: Contar pilhas
O app SHALL somar uma pilha a cada aperto do atalho ou por ajuste à mão, e reler a mesma pilha SHALL substituir a contagem anterior.

#### Scenario: Pilha relida
- **WHEN** a pessoa aperta o atalho de novo na mesma pilha
- **THEN** a quantidade é trocada, não somada

#### Scenario: Contagem errada
- **WHEN** a pessoa usa Desfazer
- **THEN** a quantidade anterior volta

### Requirement: Total e histórico
O app SHALL mostrar o total em divine, guardar um valor por dia e destacar o que está caindo de preço.

#### Scenario: Item sem preço
- **WHEN** um item contado não tem preço no dia
- **THEN** ele aparece como "sem preço hoje" e fica fora do total
