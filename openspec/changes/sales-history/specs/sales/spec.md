## Purpose
Vendas da pessoa, lidas do histórico do jogo ou marcadas por ela.

## ADDED Requirements

### Requirement: Ler o histórico
Com o histórico de vendas aberto, o atalho de imagem SHALL incluir só as vendas novas, depois de a pessoa conferir.

#### Scenario: Lida duas vezes
- **WHEN** a mesma venda aparece em duas imagens
- **THEN** ela entra uma vez só

### Requirement: À venda
A pessoa SHALL poder cadastrar um item com preço e marcar como vendido ou retirado.

#### Scenario: Vendido
- **WHEN** a pessoa marca como vendido
- **THEN** a venda entra no livro-caixa

#### Scenario: Desfeito
- **WHEN** a pessoa desfaz, retira ou apaga uma venda
- **THEN** o lançamento dela sai do livro-caixa

#### Scenario: Pagamento já contado
- **WHEN** o pagamento de uma venda marcada também aparece na contagem do stash
- **THEN** ele entra no livro-caixa uma vez só

#### Scenario: Comprador
- **WHEN** a pessoa cola a mensagem de quem quer comprar no lugar do item
- **THEN** o app recusa e não guarda o nome

### Requirement: Limite conhecido
O app SHALL explicar que não sabe de vendas com o jogo fechado enquanto não houver uma fonte autorizada, e MUST NOT consultar anúncios do trade.

#### Scenario: Jogo fechado
- **WHEN** a pessoa abre a tela sem ter jogado
- **THEN** vê a data da última mudança que ela fez nas vendas
