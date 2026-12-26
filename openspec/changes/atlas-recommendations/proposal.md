## Why
O app sugere um único caminho, para moeda, e só na árvore geral, sem explicar o porquê. Quem joga também quer saber o que a comunidade indica, em guias e vídeos, para o atlas e para o resto: campanha, primeiros mapas, moeda e bosses. Issue #33.

## What Changes
- Variantes de recomendação por objetivo e por árvore, com ordem, motivo, fontes e versão do jogo.
- Aplicar uma variante com confirmação e Desfazer.
- Lista de guias e vídeos da comunidade por objetivo, aberta pela Trilha.

## Capabilities

### New Capabilities
- `community-references`: guias e vídeos da comunidade por objetivo

### Modified Capabilities
- `atlas-plan`: recomendações por objetivo

## Impact
- `ui/recommendations.json` (dados), `ui/guides.js`, `ui/pages/atlas.js`, um botão em `ui/pages/leveling.js`.
