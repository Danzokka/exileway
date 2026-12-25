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

### Requirement: Vender primeiro
O app SHALL ordenar as pilhas por valor total, volume negociado e tendência, e SHALL explicar a posição de cada uma.

#### Scenario: Caro e sem procura
- **WHEN** um item vale muito e quase não é negociado
- **THEN** ele desce na lista com o motivo

#### Scenario: Pilha sem preço
- **WHEN** uma pilha não tem preço no dia
- **THEN** ela aparece à parte, fora da ordem, e não conta como zero

#### Scenario: Contagem antiga
- **WHEN** a contagem do stash tem mais de um dia
- **THEN** a lista mostra a data dela

### Requirement: Respeitar o que é usado
Itens etiquetados como "guardar", da lista de desejos ou pedidos pelo build seguido SHALL ficar fora.

#### Scenario: Runa do build
- **WHEN** o build seguido pede uma runa que a pessoa tem
- **THEN** só o excedente aparece para vender

#### Scenario: Quantidade desconhecida
- **WHEN** o guia cita um item sem dizer quantos, ou não diz quais runas usa
- **THEN** o app diz que não sabe, sem supor um número

#### Scenario: Ver o que ficou de fora
- **WHEN** alguma pilha fica fora, inteira ou em parte
- **THEN** o app diz quantas e por quê, e a pessoa pode ver quais
