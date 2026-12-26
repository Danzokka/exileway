## Context
O AdSense não aceita anúncio em programa de desktop. O domínio ainda não existe.

## Goals / Non-Goals
**Goals:** mostrar builds e pagar custos.
**Non-Goals:** fórum, comentários e conta de usuário.

## Decisions
- **Workers, D1 e R2**, na conta que já vai servir o download.
- **Chave de exclusão guardada no app** no lugar de conta.
- **Downloads e builds primeiro; anúncios só depois da resposta da GGG.**

### Formato público (versão 1)
JSON montado em `crates/exileway-core/src/public_build.rs`. `exway public` mostra no terminal exatamente o que sairia; nada é enviado.

| Campo | Conteúdo |
|---|---|
| `version` | `1`; o leitor recusa outra |
| `engine` | `pob` (commit do Path of Building), `game` (versão do jogo e da árvore) e `app` |
| `class`, `ascendancy`, `level` | a ascendência só aparece quando há uma |
| `measure`, `stats` | o que o `CombinedDPS` conta (`hit`, `dot`, `use`, `totem`, `minion`, `none`) e 15 números medidos na hora, com uma casa |
| `skills` | `main` e `gems` (a skill primeiro), com `name`, `level` e `quality` |
| `nodes` | números das passivas da árvore em uso |
| `items`, `jewels` | `slot` ou `node`, e `item`: `rarity`, `name`, `base`, `item_level`, `quality`, `defence`, `implicits`, `mods` |
| `left_out` | quantos nomes, mods e passivas ficaram de fora |

- **Lista do que entra, não do que sai**: cada campo é montado a partir do personagem lido. Nome do build, personagem, conta, liga (a privada tem nome escrito pela pessoa), notas, títulos, links, opções do Config, datas, histórico, stash e etiquetas nunca são copiados.
- **Só textos do jogo**: classe, gema, base, único e mod entram quando os dados do Path of Building os têm. O resto fica de fora e é contado em `left_out`.
- **Item raro ou mágico sai sem nome**: o nome sorteado não está em nenhuma lista, então não dá para separá-lo de um escrito à mão. A página mostra a base. De "Spectre" e "Companion" sai só o tipo, sem o monstro.
- **Números também têm limite**: um valor com mais de seis algarismos num mod, ou acima de 10 bilhões num total, fica de fora, porque pode ser um telefone.
- **O leitor não confia no arquivo**: até 256 KB, listas e textos com tamanho máximo, números na faixa, campo desconhecido ignorado e textos sem `/`, `\`, `<`, `>`, `&`, aspas, `@` nem endereço de site. Ele confere a forma, não se o nome existe no jogo: quem receber o envio (2.2) ainda precisa comparar com os dados do jogo, e quem mostra ainda escapa.
- **Limites**: os números contam o que está no Config, e o formato não mostra essas opções, nem gemas desligadas, nem os pontos de cada conjunto de armas.

## Risks / Trade-offs
- Moderação toma tempo → só dados estruturados, sem texto livre no começo.

## Open Questions
- Domínio.
- Resposta da GGG sobre anúncios.
- Texto de privacidade para LGPD e GDPR.
