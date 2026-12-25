## Context
A janela do overlay existe e não tira o foco do jogo. Trocar de personagem reinicia a medição no motor.

## Goals / Non-Goals
**Goals:** usar melhor uma leitura que já foi feita.
**Non-Goals:** segunda ação no jogo por tecla; substituir o overlay que a pessoa já usa.

## Decisions
- **O motor dos outros personagens fica separado** do principal e só abre quando a pessoa liga a opção.
- **A pergunta não é enviada sozinha**, porque usa a conta da pessoa.

## Risks / Trade-offs
- Mais um motor gasta memória com o jogo aberto → desligado por padrão e fechado quando parado.
