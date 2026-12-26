## Why
Quem joga quer saber quantos mapas fez, quanto tempo levou e onde morre, sem anotar nada. Issues #11, #34.

## What Changes
- O app pode iniciar com o Windows, ficar na bandeja e reagir quando o jogo abre.
- A sessão mostra mapas, tempo, mortes e níveis.

## Capabilities

### New Capabilities
- `play-session`: sessão de jogo, do abrir ao fechar

### Modified Capabilities


## Impact
- `app/src-tauri` (bandeja e início com o Windows), tela Sessão.
- Depende de: `game-log`.
