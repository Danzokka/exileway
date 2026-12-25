## Why
O Mercado já mostra preço, volume e 7 dias, mas não responde "20 gemas valem quanto?" nem avisa que um preço quase não tem negociação. Issue #2.

## What Changes
- Conversor de quantidade entre quaisquer itens do câmbio.
- Favoritos, e lista das maiores altas e quedas.
- Aviso de pouca negociação e histórico maior que 7 dias, guardado no computador.

## Capabilities

### New Capabilities


### Modified Capabilities
- `market-prices`: conversão, favoritos, confiança do preço e histórico próprio

## Impact
- `crates/exileway-core/src/prices.rs`, `ui/pages/market.js`.
