## Context
A árvore é desenhada em canvas, invisível para leitor de tela. O `app.css` tem centenas de medidas fixas em pixel, e o cartão sobre o jogo tem altura máxima.

## Goals / Non-Goals
**Goals:** mais gente conseguir usar.
**Non-Goals:** mudar a árvore dentro do jogo.

## Decisions
- **Lista de passivas ligada ao canvas** como caminho do teclado e do leitor de tela. É um `listbox` com um só ponto de foco. No DOM ficam até três opções (a anterior, a atual e a próxima), com a posição e o total em `aria-posinset` e `aria-setsize`. A ordem segue as ligações da árvore, a partir do que está alocado. Quem enxerga acompanha pelo anel e pela dica no desenho. A Árvore e o Atlas usam a mesma `treeView`; as outras telas não desenham árvore.
- **A lista inteira ficou de fora.** Medido no Chromium sem janela, com 4.916 passivas: montar todas as opções levou de 141 a 147 ms, e seriam milhares de elementos com foco. A lista curta calcula a ordem em 7 ms, e cada seta leva 4,1 ms em média (o pior caso foi 111 ms). Andando com a seta, as 4.916 foram alcançadas, todas com texto.
- **Tamanho do texto pela ampliação da janela** (`set_zoom` do webview), de 100% a 150%. As três opções:
  - Medidas relativas: trocariam centenas de valores, e o que sobrasse em pixel cortaria.
  - `zoom` do CSS: não muda as media queries e mistura as coordenadas do mouse, da dica e do canvas.
  - Ampliação da janela: aumenta tudo junto. A janela de 900 px a 150% passa a valer 600 px, e o layout estreito que já existia responde. No texto ampliado, o que terminava em reticências quebra a linha.
- **No cartão do jogo**, a janela cresce com a ampliação até o que cabe na tela. Se não couber, o cartão inteiro rola.
- **Fonte de licença livre**, dentro do app: Atkinson Hyperlegible Next variável, SIL OFL 1.1, 48 KB, sem alteração.
  - Origem: `fonts/webfonts/AtkinsonHyperlegibleNext[wght].woff2` em https://github.com/googlefonts/atkinson-hyperlegible-next, commit `7925f50f649b3813257faf2f4c0b381011f434f1` (21/02/2025; o projeto não publica versões).
  - SHA-256: `abde1ad5cf78b9ac575ef90d991f2e9101eb0b3b6668bde9a00e2e1e27d99afd`.
  - Foi escolhida por diferenciar letras parecidas (I, l, 1) sem alargar o texto como a Lexend e a OpenDyslexic. Tem os acentos do português e algarismos de mesma largura. As setas `→ ↑ ↓` não existem nela e vêm da fonte do sistema.
- **Alto contraste em três escolhas**: seguir o sistema (padrão), ligado e desligado. “Seguir” obedece a `prefers-contrast: more` e `forced-colors: active`. Com as cores do Windows em vigor, os tokens viram as cores do sistema; “Desligado” mantém as cores do app.
- **Estado da árvore por forma e espessura**, no desenho e na legenda: círculo e linha cheia no que está alocado, losango e linha tracejada mais grossa no que falta, losango duplo no próximo, quadrado no que está fora do guia.

## Contraste medido
Razão da WCAG, calculada em todas as telas, em 20 painéis e menus e no cartão do jogo, com o tema de alto contraste ligado.

| O quê | Menor razão | Mínimo |
|---|---|---|
| Texto (perda de DPS sobre a etapa escolhida, na Trilha) | 6,9:1 | 4,5:1 |
| Texto do cartão do jogo | 8,61:1 | 4,5:1 |
| Controles, ícones e medidores (Comparar) | 5,46:1 | 3:1 |
| Controles do cartão do jogo | 6,45:1 | 3:1 |
| Árvore: alocado | 11,36:1 | 3:1 |
| Árvore: a alocar | 14,19:1 | 3:1 |
| Árvore: próximo e passiva em foco | 19,69:1 | 3:1 |
| Árvore: fora do guia | 9,8:1 | 3:1 |
| Árvore: passiva e ligação não alocadas | 5,28:1 | 3:1 |
| Árvore: não alocada e fora do resultado da busca | 3,43:1 | 3:1 |

Com as cores forçadas do Windows, quem define a razão é o tema da pessoa; essa combinação foi vista em imagem, e não medida.

## Risks / Trade-offs
- A ampliação e o contraste foram conferidos no Chromium sem janela, que imita a ampliação com a largura dividida e a densidade multiplicada. → Conferir no WebView2, junto com o Narrador.
- A busca da árvore não cabe na barra com a janela estreita a 100%. → Ela aparece quando o teclado chega nela.
