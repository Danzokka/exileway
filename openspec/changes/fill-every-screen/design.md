## Context
A interface é HTML e JS puros, sem etapa de build, com componentes próprios de select, menu, painel lateral e gráficos.

## Goals / Non-Goals
**Goals:** todas as telas boas em 1920, 1440, 900 e 390 px; regra que não depende de memória.
**Non-Goals:** trocar de framework; redesenhar o que já foi aprovado.

## Decisions
- **Ficar sem React.** Migrar refaria todas as telas sem mudar nada para quem usa. Rever só se a manutenção travar.
- **Preencher com dado que falta, não com enfeite.** Exemplos: histórico de testes no E se, detalhes do mod na Fila.
- **Teste por captura e por medida.** Um roteiro no navegador mede a sobra de cada tela em cada largura.

## Risks / Trade-offs
- Conteúdo a mais pode pesar a tela → cada painel novo precisa responder a uma pergunta de quem joga.

## Medidas
Altura vazia embaixo, em parte da altura útil da tela, medida por `node tests/ui/screens/measure.js` com dados inventados. A sobra vai do último texto, figura ou controle até o fim da área: fundo de painel esticado não conta como conteúdo. Onde há seta, é antes → depois. A última coluna é a tela sem dados, em que sobra espaço porque não há o que mostrar.

| Tela | 1920×1040 | 1440×900 | 900×900 | 390×844 | Sem dados, 1920 |
|---|---|---|---|---|---|
| Personagem | 2% | 0% | 0% | 0% | 2% |
| Trilha | 20% | 0% | 0% | 0% | 34% |
| Builds guardados | 67% | 57% | 49% | 0% | 46% |
| O que mudou | 54% | 46% | 18% | 0% | 46% |
| Histórico | 0% | 0% | 0% | 0% | 30% |
| Equipamento | 2% | 0% | 0% | 0% | 2% |
| Gemas | 0% → **4%** | 0% | 0% | 0% | 4% |
| Árvore | 1% | 1% | 1% | 1% | 1% |
| Atlas | 1% | 1% | 1% | 1% | 1% |
| Áreas e notas | 0% | 0% | 0% | 0% | 0% |
| E se | 16% | 0% | 0% | 0% | 37% |
| Dano real | 0% | 0% | 0% | 0% | 0% |
| Entender a morte | 3% | 0% | 0% | 0% | 3% |
| Fila | 0% | 0% | 0% | 0% | 32% |
| Comparar | 22% | 9% | 0% | 0% | 44% |
| Troca de build | 0% | 0% | 0% | 0% | 45% |
| Lista de desejos | 60% | 51% | 40% | 6% | 44% |
| Mercado | 0% | 0% | 0% | 0% | 0% |
| Stash | 25% | 12% | 0% | 0% | 44% |
| Configurações | 0% | 0% | 0% | 0% | 0% |
| Sessão | 0% | 0% | 0% | 0% | 46% |
| Mapas | 58% → **15%** | 50% → **0%** | 50% → **0%** | 47% → **0%** | 46% |
| Livro-caixa | 42% → **14%** | 32% → **0%** | 5% → **0%** | 0% | 95% |
| Vendas | 54% | 46% | 45% | 24% | 40% |
| Crafts | 1% | 0% | 0% | 0% | 46% |
| Crafts da liga | 0% | 0% | 0% | 0% | 0% |
| Notas de patch | 23% | 10% | 0% | 0% | 67% |

A medida só vê a última linha da tela. Buracos no meio, como o de Gemas e o da Troca de build, foram achados nas capturas.

## O que mudou em cada tela
- **E se:** os testes da sessão ficam embaixo do resultado, com as mudanças, o DPS e a vida efetiva de cada um. Um clique volta ao teste, e Desfazer traz o cenário anterior. São os últimos 20, do personagem em uso, e somem ao fechar o app.
- **Fila:** a busca no trade mostra a peça de hoje naquele espaço, os mods dela e o que se perde sem ela.
- **Gemas:** em tela larga, “Trocas que compensam” foi para a coluna do meio, que acabava na metade. Nada novo na tela.
- **Mapas:** uma linha por sessão, com mapas por hora e mortes, para ver se o ritmo mudou. O clique abre a sessão.
- **Livro-caixa:** o saldo somado, dia a dia, a partir de dois dias com lançamentos.
- **Troca de build:** as etapas começam logo abaixo do texto; antes ficava um buraco no meio do painel.
- **Trilha e Stash em 900 px:** os botões do topo passavam da janela em 6 e 2 px e agora quebram de linha.
- **Dano real, Stash e Configurações:** já estavam dentro do limite e ficaram como estavam.

## Listas de quem usa
Builds guardados, O que mudou, Lista de desejos e Vendas passam de um quarto quando a pessoa guardou pouca coisa. Elas acabam onde acaba a lista, e não falta dado que responda a outra pergunta. O roteiro mede as quatro, mas não reprova.

## No CI
O roteiro roda no CI com o Chrome que já vem na máquina e o `playwright-core` travado por versão e hash em `tests/ui/screens`, fora do app. Ele reprova tela acima de um quarto em 1920×1040, rolagem lateral, erro de página e `undefined` ou `NaN` na tela. Os controles nativos são conferidos por `tests/ui/native-controls.test.js`, que lê o código e aponta arquivo e linha.
