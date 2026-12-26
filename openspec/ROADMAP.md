# Roteiro do ExileWay

O que existe está em `specs/`. O que falta está em `changes/`, uma pasta por entrega, com motivo, requisitos, decisões e tarefas. Este arquivo dá a ordem. Dentro de cada versão, a ordem da tabela é a sugerida. O que falta conferir no Windows e no jogo está junto em [`docs/windows-test.md`](../docs/windows-test.md), na ordem de teste.

## 0.2.2

Fechar o que já está pronto e publicar.

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`clipboard-on-keypress`](changes/clipboard-on-keypress/proposal.md) | Ler a área de transferência só quando a pessoa apertar | #1 | falta conferir no jogo |
| [`rename-to-exileway`](changes/rename-to-exileway/proposal.md) | Nome ExileWay, com passagem de quem usava o antigo | #26 | falta marca e uma atualização real |
| [`publish-on-r2`](changes/publish-on-r2/proposal.md) | Publicar no Cloudflare R2 e fechar o código | #27 | código pronto; falta a conta da Cloudflare ([passo a passo](../delivery/RUNBOOK.md)) |

## 0.3.0

O personagem e o stash de verdade, e medidas em que dá para confiar.

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`game-log`](changes/game-log/proposal.md) | Ler o log do jogo e saber que o save ficou para trás | #10 | pronto; falta conferir no jogo |
| [`stash-from-screenshot`](changes/stash-from-screenshot/proposal.md) | Ler a aba do stash a partir de uma imagem | #8 | pronto; falta conferir no jogo e em outras abas |
| [`ask-permissions`](changes/ask-permissions/proposal.md) | Perguntas à GGG e aos sites de builds | #18 | perguntas escritas; falta enviar |
| [`overlay-more-actions`](changes/overlay-more-actions/proposal.md) | Mais no overlay: outros personagens e pergunta ao assistente | #3, #4, #15 | pronto; falta conferir no Windows com o jogo |
| [`fill-every-screen`](changes/fill-every-screen/proposal.md) | Telas cheias e regras de interface no CI | #28 | pronto; falta ver o passo novo rodar no CI |

## 0.4.0

A sessão de jogo, o dinheiro e o craft.

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`assistant-knowledge`](changes/assistant-knowledge/proposal.md) | Assistente que conhece stash, preços e builds guardados | #15 | pronto; falta uma conversa real com o assistente |
| [`session-summary`](changes/session-summary/proposal.md) | Resumo da sessão e abrir junto com o jogo | #11, #34 | pronto; falta conferir no Windows com o jogo |
| [`session-earnings`](changes/session-earnings/proposal.md) | Ganhos da sessão e livro-caixa | #12, #40 | pronto; falta conferir no Windows com o jogo |
| [`sales-history`](changes/sales-history/proposal.md) | Histórico de vendas | #9 | pronto à mão; ler o histórico por imagem espera um print do jogo |
| [`notifications`](changes/notifications/proposal.md) | Avisos do Windows e da ilha | #13, #29 | pronto; falta conferir no Windows com o jogo |
| [`item-tags`](changes/item-tags/proposal.md) | Etiquetas e notas nos itens | #41 | pronto; falta conferir no jogo |
| [`craft-or-buy`](changes/craft-or-buy/proposal.md) | Craftar ou comprar, com a rota fixada no overlay | #38, #42 | pronto; falta conferir no jogo |
| [`craft-history`](changes/craft-history/proposal.md) | O item antes e depois do craft | #23 | pronto; falta conferir no jogo |
| [`craft-guides`](changes/craft-guides/proposal.md) | Guias de craft a partir de vídeo | #32 | pronto; falta montar um guia de verdade com o assistente e conferir o cartão no jogo |
| [`respec-simulation`](changes/respec-simulation/proposal.md) | Simular a troca de build antes de gastar ouro | #21 | pronto; falta a fórmula do ouro |
| [`atlas-recommendations`](changes/atlas-recommendations/proposal.md) | Árvores de atlas recomendadas por objetivo, com fontes da comunidade | #33 | pronto; falta conferir no jogo |
| [`patch-alert`](changes/patch-alert/proposal.md) | Notas de patch lidas pelo olhar da pessoa | #37 | pronto para notas coladas; aviso automático espera uma fonte que permita a leitura |
| [`death-recap`](changes/death-recap/proposal.md) | Explicar a morte pelo Death Recap | #22 | mortes chegam e são medidas sozinhas, e o golpe pode ser digitado; falta conferir o aviso no Windows, confirmar no jogo se o valor é antes ou depois das defesas, e ler por imagem |
| [`voice-assistant`](changes/voice-assistant/proposal.md) | Assistente por voz | #31 | `overlay-more-actions` |

## 0.5.0

Abrir para a comunidade.

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`first-minutes`](changes/first-minutes/proposal.md) | Instalar e entender o app nos primeiros minutos | #17 | tour pronto; faltam três pessoas novas testando e o instalador desenhado; `publish-on-r2` |
| [`english-app`](changes/english-app/proposal.md) | App em inglês | #16 | pronto; falta conferir no Windows: idioma do sistema, bandeja, instalador e jogo em outro idioma |
| [`accessible-text-and-tree`](changes/accessible-text-and-tree/proposal.md) | Árvore em alto contraste e texto ajustável | #24 | pronto; falta conferir com o Narrador e o cartão a 150% no Windows |
| [`area-guide`](changes/area-guide/proposal.md) | Guia da área e notas do atlas | #25 | pronto; falta conferir no Windows com o jogo |

## Site

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`community-site`](changes/community-site/proposal.md) | Site com builds compartilhadas e anúncios | #19 | `publish-on-r2`, `ask-permissions`, `english-app`; os anúncios esperam a resposta da GGG; o resto não |

## Depende de fora

| Change | O que entrega | Issues | Depende de |
|---|---|---|---|
| [`account-import`](changes/account-import/proposal.md) | Trazer personagem e stash pela conta do jogo | #45 | `ask-permissions`; a GGG aceitar aplicativos novos |

## Issues que já têm entrega no app

| Issue | O que existe | O que falta |
|---|---|---|
| #2 | Mercado com conversor, favoritos, altas e quedas | |
| #3, #4 | Overlay com o ganho do item | `overlay-more-actions` |
| #5, #39 | Fila com mods obrigatórios, jewels, conjunto e orçamento | conferir os links no site |
| #6, #7 | Builds guardados e o que mudou em cada versão | |
| #1 | Atalho que copia e lê uma vez | conferir no jogo |
| #8 | Stash por pilha, à mão ou por imagem da aba | conferir no jogo e em outras abas |
| #10 | Log do jogo em inglês, com permissão e aviso de save atrasado | conferir no jogo; outros idiomas |
| #26 | Nome novo em tudo e instalador que leva os dados | marca e uma atualização real |
| #28 | Componentes próprios, sem controle nativo | `fill-every-screen`; a troca para React saiu do plano |
| #29 | Ilha com estado, avisos e Desfazer | `notifications` |
| #30 | Assistente à direita, com contexto, modelos, fila e cartões | nada |
| #42 | Ideia de craft com preços | `craft-or-buy` |

A issue #20 é o roteiro antigo; este arquivo toma o lugar dela.

## Limites

- Sem API do trade, sem ler memória ou tráfego do jogo, sem automatizar o jogo.
- Uma ação e uma leitura por tecla apertada. Imagem da tela só no que `stash-from-screenshot` descreve.
- Login só pelo caminho oficial da GGG, com cadastro próprio.
- Preço de item raro e chance de craft nunca são inventados. Simulação é chamada de simulação.
- Mudança sugerida por IA só vale depois de aprovada.
- Anúncios só no site.
- O app complementa os overlays que a pessoa já usa. Nenhum atalho padrão usa Alt+E.

## Fora do plano

Meta semanal, "pronto para o boss", cartão da build e troca da interface para React.

## Como usar

1. Escolha a próxima change da tabela e leia `proposal.md`, `design.md` e `specs/`.
2. Se houver grupo "Protótipo" em `tasks.md`, faça primeiro e registre o resultado em `design.md`.
3. Marque as tarefas conforme terminar e rode `openspec validate --all --strict`.
4. Com tudo conferido, `openspec archive <change>` leva os requisitos para `specs/`.
