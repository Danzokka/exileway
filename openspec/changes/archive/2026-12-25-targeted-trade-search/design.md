## Context
O filtro exato de mods já existe no link que o assistente monta. A fila mostra custo, mas não considera orçamento.

## Goals / Non-Goals
**Goals:** a pessoa abrir o trade e só ver item que serve.
**Non-Goals:** pesquisar no trade pelo app; prometer a melhor combinação possível.

## Decisions
- **Obrigatório vira filtro exato junto dos pesos**, na mesma busca.
- **Combinação por aproximação:** começa pelo melhor ganho por divine, mede o conjunto e troca peças enquanto melhorar, com limite de medições.

## Risks / Trade-offs
- Filtros demais fazem o trade recusar a busca → limitar a quantidade e avisar qual saiu.
