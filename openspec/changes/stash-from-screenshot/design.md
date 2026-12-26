## Context
O PoE2 não tem API de stash para aplicativos. Copiar a aba inteira exigiria uma ação no jogo por item, o que a regra de uma ação por tecla não permite. As abas de moeda, runas e essências têm lugar fixo para cada item.

## Goals / Non-Goals
**Goals:** atualizar uma aba em menos de um minuto, com a pessoa no controle.
**Non-Goals:** ler várias abas sozinho; reconhecer equipamento raro; leitura contínua da tela.

## Decisions
- **Tudo no computador.** O app acha os espaços pelo fundo azul, compara cada ícone com os do poe.ninja e lê número e grau por modelo de letra. Serve para qualquer aba, não só as de lugar fixo, e a imagem não sai da máquina.
- **Sem modelo de IA.** Na aba de moeda de referência, os 37 espaços foram achados e os 30 itens com preço saíram com nome, quantidade e grau certos, 2 deles marcados para conferir. O modelo custaria a conta da pessoa sem ganho.
- **A leitura cai sempre na mesma tela de conferência**, seja qual for o caminho.
- **Atalho separado do Alt+X** e desligado até a pessoa aceitar a explicação.

## Risks / Trade-offs
- Resolução, escala e HDR mudam a imagem → calibrar pela moldura da aba e testar em várias resoluções.
- Um dígito errado muda muito o total → destacar diferença grande em relação à contagem anterior.
- A regra da GGG não cita captura de imagem → perguntar e poder desligar a função numa atualização.

## Open Questions
- Acerto nas abas de gemas, runas e essências, e em 2560×1440 de verdade: por enquanto só há uma imagem real, da aba de moeda em 1080p.
- Resposta da GGG: ver `ask-permissions`.
