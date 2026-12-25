## Context
O stash guarda um valor por dia, sem abas nem itens de cada contagem.

## Goals / Non-Goals
**Goals:** saber quanto rende jogar.
**Non-Goals:** registrar drops um a um.

## Decisions
- **Guardar a contagem inteira de cada aba**, não só o total.
- **Meta semanal fica de fora**, como decidido.
- **Cada leitura guardada de uma aba é uma contagem.** Não há botão de começo e fim: valem a primeira e a última contagem de cada aba entre o começo da sessão e o da próxima. Uma contagem errada pode ser tirada, com Desfazer.
- **Quantidade à parte do preço.** A contagem aponta para a hora dos preços. O que entrou e saiu usa o preço do fim; a mudança de preço é a quantidade do começo vezes a diferença entre os dois preços.
- **O app nunca adivinha a categoria**, porque o log não diz o que foi trocado. Ele pergunta só pelo que ainda não foi lançado na sessão.
- **Pilha somada à mão ou com Alt+X não entra**, porque não diz a aba.

## Risks / Trade-offs
- Contagem incompleta vira ganho falso → comparar só abas contadas nas duas pontas.
