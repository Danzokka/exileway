## Why
A pessoa quer saber o que vendeu, quando e por quanto, sem digitar nada e, de preferência, sem entrar no jogo. Issue #9.

## What Changes
- O app lê os anúncios da própria pessoa no site do trade, pelo nome da conta e sem login, e a tela Vendas se preenche sozinha. Vem desligado.
- Item que sai da loja conta como vendido. O mesmo item de volta descarta a venda.
- Aviso “item vendido”, com chave própria.
- O cadastro à mão continua, como reserva, no fim da tela.
- Ler o histórico de vendas do jogo por imagem, uma por aperto, continua em aberto.

## Capabilities

### New Capabilities
- `sales`: o que está à venda, o que foi vendido, quando e por quanto

### Modified Capabilities
- `market-prices`: a leitura dos anúncios da própria pessoa passa a ser a única consulta ao site do trade

## Impact
- Tela Vendas, Livro-caixa, Avisos e Configurações.
- `exileway-trade::shop` (pergunta, resposta e impressão digital, sem rede) e `exileway-core::shop` (rede, ritmo e comparação).
- README, nos dois idiomas: o app passa a contatar o site do trade quando a pessoa liga.
- Depende de: `stash-from-screenshot`, `session-earnings`, `notifications`.
