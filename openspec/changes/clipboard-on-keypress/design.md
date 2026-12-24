## Context
`ui/tools.js` chamava `copied_item` por `setInterval`. O comando já devolvia só texto que parece item.

## Goals / Non-Goals
**Goals:** uma cópia e uma leitura por tecla; resultado sobre o jogo sem tirar o foco dele; atalho que não dispute com o jogo nem com outro overlay.
**Non-Goals:** ler a tela ou a memória do jogo; mais de uma ação no jogo por tecla.

## Decisions
- **`tauri-plugin-global-shortcut`, registrado no Rust.** O Rust lê a área de transferência no evento da tecla e envia o item à tela. O comando `copied_item` deixa de existir, então nenhuma tela consegue ler por conta própria.
- **O app envia Ctrl+C só com o jogo na frente.** Ele espera a área de transferência mudar e parar de mudar, e então lê uma vez. Fora do jogo não digita nada e usa o que a pessoa já copiou.
- **A janela sobre o jogo tem o tamanho do cartão** e abre sem ativação, para não segurar cliques nem teclado.
- **Só no apertar, não no soltar nem na repetição.** Segurar a tecla conta como uma leitura.
- **Padrão `Alt+X`.** Alt+E é o atalho do PoE Overlay. Se o registro falhar, o app avisa e pede outro; não tenta alternativas sozinho.
- **Atalho em `settings.json`**, com vazio significando desligado.

## Risks / Trade-offs
- O atalho global vale também fora do jogo → pode ser trocado e desligado.
- Outro programa pode já usar a combinação → o registro falha e a tela mostra isso.
