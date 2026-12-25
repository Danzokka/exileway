## Context
O app hoje só existe com a janela aberta.

## Goals / Non-Goals
**Goals:** resumo sem esforço, com consumo baixo.
**Non-Goals:** ler o jogo além do log e do nome do processo.

## Decisions
- **Procurar só o nome do processo**, sem abri-lo.
- **O log dá os limites da sessão.** A linha que o jogo escreve ao abrir e a hora da linha anterior dizem quando ele abriu e fechou, mesmo com o app desligado. Só essas horas são guardadas. Voltar em menos de 10 minutos continua a mesma sessão; sem essa linha, 3 horas sem eventos encerram.
- **Sessões não têm arquivo próprio.** São montadas dos eventos já guardados pelo `game-log`, e apagar o que foi lido apaga as sessões.
- **O número da instância separa os mapas.** Voltar pelo portal repete o número e não conta outro mapa.
- **Tela separada para mapas**, ordenada pelos que mais matam.

## Risks / Trade-offs
- Programa na bandeja incomoda → desligado por padrão e com saída clara.
- A linha de abertura foi reconhecida pelo formato conhecido do jogo, sem um log real à mão → conferir com o jogo; a regra das 3 horas cobre a falta dela.
