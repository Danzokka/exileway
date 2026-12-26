## Purpose
O que a pessoa tem à venda e o que vendeu, lido da loja dela, do histórico do jogo ou marcado por ela.

## ADDED Requirements

### Requirement: Acompanhar a loja
Depois que a pessoa confirmar a conta, o app SHALL ler os anúncios dela na liga do personagem ao abrir, a cada 15 minutos e quando ela pedir, sem login, cookie ou token. Antes disso, e depois que ela desligar, MUST NOT contatar o site.

#### Scenario: Ligar
- **WHEN** a pessoa abre Vendas pela primeira vez
- **THEN** vê a conta sugerida, o que é contatado e o risco, e nada é lido até ela confirmar

#### Scenario: O site recusa
- **WHEN** o site responde 403, 429 ou algo que o app não entende
- **THEN** o app para, diz isso na tela e só tenta sozinho depois do prazo

### Requirement: Concluir a venda
Um item que falta numa leitura completa SHALL passar para Vendidos com o preço anunciado e a janela de tempo, e entrar no livro-caixa marcado como concluído pelo app. Uma leitura parcial, vazia ou com falha MUST NOT concluir venda por si só.

#### Scenario: Saiu da loja
- **WHEN** o item estava na leitura das 14:00 e falta na das 14:15, com outros ainda lá
- **THEN** aparece como vendido entre 14:00 e 14:15, e a venda entra no livro-caixa

#### Scenario: Voltou
- **WHEN** um item com as mesmas propriedades aparece numa leitura seguinte
- **THEN** a venda é descartada, o lançamento sai do livro-caixa e o item continua à venda, com o preço novo se mudou

#### Scenario: Só o preço mudou
- **WHEN** o mesmo item aparece com outro preço
- **THEN** só o preço muda

#### Scenario: Leitura parcial
- **WHEN** o app não consegue ver todos os anúncios
- **THEN** a tela diz quantos viu, e o que não foi visto continua à venda

#### Scenario: Tudo sumiu
- **WHEN** nenhum dos itens acompanhados aparece numa leitura
- **THEN** o app espera uma segunda leitura concordar antes de concluir

#### Scenario: Outra liga ou conta
- **WHEN** a pessoa troca de liga, troca de conta ou desliga
- **THEN** nenhuma venda é concluída por isso

### Requirement: A decisão da pessoa vale
O app MUST NOT mudar o que a pessoa corrigiu numa venda, nem duplicar o que ela digitou.

#### Scenario: Eu tirei
- **WHEN** a pessoa clica em “Eu tirei”
- **THEN** a venda sai do livro-caixa, a decisão continua nas leituras seguintes, e Desfazer a traz de volta

#### Scenario: Já estava anotado
- **WHEN** o app acha na loja um item que a pessoa tinha digitado
- **THEN** os dois viram um só

#### Scenario: Pagamento já lançado
- **WHEN** o livro-caixa já tem uma venda feita à mão que pode ser o mesmo pagamento
- **THEN** o app não lança outra e pede para a pessoa dizer

### Requirement: Ler o histórico
Com o histórico de vendas aberto, o atalho de imagem SHALL incluir só as vendas novas, depois de a pessoa conferir.

#### Scenario: Lida duas vezes
- **WHEN** a mesma venda aparece em duas imagens
- **THEN** ela entra uma vez só

### Requirement: À venda
A tela SHALL mostrar o que está à venda, com preço, há quanto tempo e o total em divine pelo preço de hoje. A pessoa SHALL também poder cadastrar um item com preço e marcar como vendido ou retirado.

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
O app SHALL dizer quando leu a loja pela última vez e quais vendas concluiu por conta própria. MUST NOT ler anúncios de outra conta nem guardar dado de quem compra.

#### Scenario: App fechado
- **WHEN** um item saiu da loja com o app fechado
- **THEN** a venda mostra a janela inteira, da última leitura com ele até a primeira sem ele
