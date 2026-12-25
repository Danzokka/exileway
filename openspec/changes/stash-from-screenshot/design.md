## Context
O PoE2 não tem API de stash para aplicativos. Copiar a aba inteira exigiria uma ação no jogo por item, o que a regra de uma ação por tecla não permite. As abas de moeda, runas e essências têm lugar fixo para cada item.

## Goals / Non-Goals
**Goals:** atualizar uma aba em menos de um minuto, com a pessoa no controle.
**Non-Goals:** ler várias abas sozinho; reconhecer equipamento raro; leitura contínua da tela.

## Decisions
- **Lugar fixo primeiro.** Nas abas especiais, a posição diz qual é o item, e só falta ler o número. Isso pode rodar no computador, sem gastar a conta da pessoa.
- **Modelo de IA como segundo caminho**, para abas comuns e números incertos, pelo agente e pelo modelo que a pessoa escolheu.
- **A leitura cai sempre na mesma tela de conferência**, seja qual for o caminho.
- **Atalho separado do Alt+X** e desligado até a pessoa aceitar a explicação.

## Risks / Trade-offs
- Resolução, escala e HDR mudam a imagem → calibrar pela moldura da aba e testar em várias resoluções.
- Um dígito errado muda muito o total → destacar diferença grande em relação à contagem anterior.
- A regra da GGG não cita captura de imagem → perguntar e poder desligar a função numa atualização.

## Open Questions
- Acerto do caminho local e do modelo nas abas de moeda, gemas e essências.
- Tempo e custo de uma leitura por modelo.
- Resposta da GGG: ver `ask-permissions`.
