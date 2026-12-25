## Why
As melhorias que o Path of Building não calcula estão escritas à mão para uma skill só. Quem joga com outra classe recebe menos ajuda e não sabe disso. Pedido sem issue.

## What Changes
- As notas passam a valer por condição (skill, gema, mod ou ascendência), e não por um personagem.
- O app diz quando não tem notas para a skill da pessoa.
- O app é testado com personagens de todas as classes.

## Capabilities

### New Capabilities
- `build-advice`: conselhos medidos e notas para qualquer classe

### Modified Capabilities


## Impact
- `ui/notes.json`, `crates/exileway-core/src/advice`, `crates/exileway-core/src/collect`.
- Builds de teste fictícios, sem dado pessoal.
