## ADDED Requirements

### Requirement: Vender primeiro
O app SHALL ordenar as pilhas por valor total, volume negociado e tendência, e SHALL explicar a posição de cada uma.

#### Scenario: Caro e sem procura
- **WHEN** um item vale muito e quase não é negociado
- **THEN** ele desce na lista com o motivo

### Requirement: Respeitar o que é usado
Itens etiquetados como "guardar", da lista de desejos ou pedidos pelo build seguido SHALL ficar fora.

#### Scenario: Runa do build
- **WHEN** o build seguido pede uma runa que a pessoa tem
- **THEN** só o excedente aparece para vender
