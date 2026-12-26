## 1. Base
- [x] 1.1 Função de texto, plural, número e data
- [x] 1.2 Conferência de chaves no CI
- [x] 1.3 Escolha do idioma, casca do app, Configurações, avisos e Livro-caixa

## 2. Telas
As regras estão em `design.md`. O tamanho é a contagem de trechos com português que havia no código.

- [x] 2.1 Extrair e traduzir todas as telas e o overlay
  - [x] 2.1.1 Personagem, builds e notas de patch (cerca de 480): `pages/character`, `gear`, `gems`, `tree`, `atlas`, `leveling`, `library`, `history`, `respec`, `patch`; `tree.js`, `guides.js`
  - [x] 2.1.2 Luta, testes, sessões e áreas (cerca de 435): `pages/lab`, `fight`, `fight-sim`, `death`, `compare`, `session`, `areas`; `game.js`, `area-guide.js`
  - [x] 2.1.3 Compras, stash, vendas e crafts (cerca de 450): `pages/upgrades`, `wishlist`, `market`, `stash`, `tab`, `sales`, `crafting`, `recipes`; `sell-first.js`, `tags.js`, `item.js`, `craft-steps.js`
  - [x] 2.1.4 Assistente, cartão do jogo e guias de vídeo (cerca de 455): `assistant/*`, `overlay.js`, `craft-diff.js`, `craft-route.js`, `recipe-card.js`, `my-guides.js`
  - [x] 2.1.5 Conteúdo (cerca de 1.000 textos): `crafts.json`, `areas.json` e `recommendations.json` por `ui/lang/content.en.json`, com a conferência. Depois de 2.1.1, 2.1.2 e 2.1.4, que mexem em quem lê esses arquivos
- [ ] 2.2 CLI, ferramentas, assistente, bandeja, instalador, nome do CSV e README (5 textos e as 107 linhas do README)
  - [x] 2.2.1 CLI, ferramentas e assistente conferidos, nome do CSV e README nos dois idiomas
  - [x] 2.2.2 Textos da bandeja e do instalador nos dois idiomas
  - [ ] 2.2.3 No Windows: trocar o idioma com o ícone na bandeja, e abrir o instalador e o desinstalador com o Windows em português e em outro idioma

## 3. Conferir
- [x] 3.1 Revisar as telas em inglês, com `measure.js --lang=en` no CI
- [ ] 3.2 No Windows: idioma do sistema, troca com o cartão aberto e item copiado com o jogo em outro idioma
