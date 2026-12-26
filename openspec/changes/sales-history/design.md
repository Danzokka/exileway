## Context
A API oficial da GGG não tem histórico de vendas do jogador. O site do trade mostra, sem login, os anúncios de uma conta, e um anúncio que some pode ter sido vendido ou retirado.

## Goals / Non-Goals
**Goals:** a tela se preenche sozinha, e a pessoa só revisa; nunca dizer que vendeu sem ter visto a loja inteira.
**Non-Goals:** ler anúncios de outra pessoa; saber quem comprou; login, cookie ou token; ler a loja com o app fechado.

## Decisão da pessoa que usa, em 26/12/2026
Ela pediu, sabendo do risco: “o app olha a minha loja; se um item saiu, foi vendido; se exatamente o mesmo item voltar, a venda é descartada, porque eu só o tirei e pus de volta”. Isso muda a regra anterior deste projeto, de não consultar o site do trade, só para este uso.

**Fonte**, conferida sem login em 26/12/2026:
- `POST https://www.pathofexile.com/api/trade2/search/poe2/<liga>`, com a conta no filtro, devolve o total e uma parte dos identificadores. Conta que não existe devolve total 0, sem erro. Liga que não existe devolve 400.
- `GET https://www.pathofexile.com/api/trade2/fetch/<até 10 identificadores>` devolve o preço, a data e o item.
- Os limites por rede vêm nos cabeçalhos `X-Rate-Limit-*` (naquele dia, 30 buscas e 50 pedidos de detalhes a cada 5 minutos).

**Risco**: vai contra os termos da GGG (7.3 e 7.6), e a documentação para desenvolvedores não libera as APIs internas. O site pode bloquear a rede por um tempo, a GGG pode agir contra a conta, e a resposta pode mudar sem aviso. A tela diz isso antes de ligar.

**O que reduz o risco**: vem desligado; só a conta que a pessoa confirmou; `User-Agent` `ExileWay`; nenhum cookie, sessão ou token, nem os que o site tenta gravar; uma leitura ao abrir e uma a cada 15 minutos; uma chave em Configurações desliga.

## Decisions
- **O nome da conta** é sugerido pelo `Settings.xml` do Path of Building. O mesmo arquivo guarda sessões e tokens: o app tira dele só o atributo `lastAccountName`, e nada mais sai da função. A versão atual do Path of Building nem sempre o preenche; sem ele, a pessoa digita.
- **Ritmo.** Ao abrir (não mais que uma vez a cada 5 minutos), a cada 15 minutos e no botão Atualizar (não mais que uma vez por minuto). Loja vazia: a cada hora. Loja com mais de 150 anúncios: a cada 30 minutos, e assim até uma hora. O app usa no máximo metade de cada limite do site, porque a pessoa usa o site na mesma rede.
- **Recusa.** 429 espera o `Retry-After`, e nem o botão passa por cima. 401 ou 403 espera 6 horas, e resposta que o app não entende, uma hora; nesses dois o botão ainda tenta. O prazo fica guardado, e reabrir o app não o zera.
- **Leitura completa.** Só ela conclui que algo saiu. É completa quando o app tem tantos identificadores quanto o total e recebeu os detalhes de todos. Acima do que cabe numa resposta, pergunta também do mais caro para o mais barato e depois por faixa de preço. Com mais de 500 anúncios, ou com mais itens de mesmo preço do que cabe, a leitura fica parcial e a tela diz.
- **Impressão digital do item**: nome, tipo, base, raridade, nível, pilha, qualidade, nível de gema, encaixes, runas, estado (corrompido, espelhado etc.) e cada mod com os valores. Preço, lugar, data e identificador ficam de fora. Mudar essa lista faz todo item guardado parecer outro.
- **O identificador do anúncio** só serve para pedir os detalhes e não contar um anúncio duas vezes na mesma leitura. Não se sabe se ele sobrevive a tirar e pôr de volta, então nada o guarda. É igual ao identificador do item na resposta.
- **Itens iguais são contados**, e o preço diz qual deles ficou.
- **Tudo sumir de uma vez** pede uma segunda leitura completa, pelo menos 10 minutos depois: é também o que se vê quando a conta troca de nome ou o site falha calado. A venda fica com a hora da primeira falta.
- **Liga, conta e chave.** Uma leitura só conclui sobre a liga e a conta que leu. Se a pessoa corrige o nome da conta, os mesmos itens voltam e as vendas são descartadas.
- **A janela** vai da última vez que o app viu o item até a primeira leitura completa sem ele. Com o app fechado, ela pode ter dias.
- **O que a pessoa decide fica.** “Eu tirei” vale até o item voltar à loja. Uma venda corrigida por ela não é mais desfeita: se o item voltar, entra como outro anúncio. Um anúncio que o site ainda mostra depois da decisão dela é ignorado.
- **O anúncio se junta ao que foi digitado** pelo nome, pela base e pelo nível do item, quando há.
- **O Livro-caixa** recebe a venda pelo mesmo caminho da marcada à mão. A venda que o app concluiu não diz quando o pagamento foi recolhido, então ela só abate do que entrou nas contagens e nunca cria uma saída. Se já há uma venda lançada à mão que pode ser o mesmo pagamento, o app não lança: marca “confira o Livro-caixa” e a pessoa escolhe.
- **Sem preço inteiro em moeda conhecida**, o anúncio novo fica de fora, e a tela diz quantos.
- **Na leitura por imagem**, ainda em aberto: a mesma captura do stash, com a venda identificada por item, preço e hora mostrada.
- **A leitura por imagem fica para depois.** O exileway-vision reconhece ícones e os algarismos das pilhas, não texto corrido. O histórico de vendas é texto, então exigiria OCR, uma dependência ou um modelo novo, e não há uma imagem real para medir. Sem leitura, também não há vendas para juntar: a função que evita repetir (2.1) só entra com ela.
- **A venda é um lançamento do livro-caixa**, e não um segundo total. Marcar como vendido grava a venda e o lançamento (a moeda recebida, categoria Venda) no mesmo arquivo e na mesma gravação. O identificador do lançamento sai do da venda: corrigir troca o lançamento, e desfazer, retirar ou apagar o tira. No Livro-caixa essa linha só leva à venda, para os dois não discordarem.
- **O pagamento não conta duas vezes com as contagens do stash.** O saldo da tela Sessão sai só das contagens e não muda. Os totais do Livro-caixa somam só lançamentos, e a pergunta “De onde veio?” é a diferença das contagens menos o que já foi lançado na sessão:
  - venda marcada entre as duas contagens: desconta da diferença por inteiro. Se a moeda entrou e já saiu, o app pergunta para onde ela foi;
  - venda marcada antes da primeira ou depois da última: o app não sabe se a contagem já tinha o pagamento. Ela só abate do que entrou e nunca cria uma saída. A próxima contagem acerta a conta;
  - pagamento que a pessoa já tinha lançado como Venda pela pergunta: ao marcar, ela escolhe entre lançar agora e ligar ao lançamento que existe. O app não escolhe por ela. Um lançamento aceita várias vendas, até a quantidade dele.
- **O item vendido não entra como saída.** O app não sabe quanto ele valia antes. Uma pilha contada no stash continua aparecendo como saída, com a pergunta de sempre.
- **Valor em divine no preço do dia da venda.** Sem preço guardado desse dia, o lançamento fica sem valor e fora do total, como os outros.
- **A hora da venda marcada à mão é a hora em que a pessoa marcou**, e a tela diz isso.
- **Nada sobre o comprador.** O site não o mostra, não há campo para ele, e a mensagem de compra do jogo é recusada no lugar do item.

## Risks / Trade-offs
- **Um item que sumiu pode não ter sido vendido**: a pessoa o tirou e ainda não pôs de volta, usou, vendeu por troca direta por outro preço, ou o site demorou a mostrá-lo. A tela marca “concluído pelo app”, mostra a janela, e “Eu tirei” corrige com um clique.
- **Um item que voltou pode ser outro igual**: duas pilhas idênticas da mesma moeda têm a mesma impressão digital. Se a pessoa vende uma e depois anuncia outra igual, a venda verdadeira é descartada. Fica em “Voltaram, venda descartada”, e ela pode anotar à mão.
- Pôr uma runa, mudar a qualidade ou o tamanho da pilha faz o item parecer outro: o antigo conta como vendido.
- Conta que trocou de nome devolve zero, como uma loja vazia. Depois da segunda leitura, tudo conta como vendido até a pessoa corrigir o nome.
- Pagamento recolhido numa sessão depois da venda → a pergunta “De onde veio?” aparece mesmo assim.
- O histórico do jogo pode mostrar só tempo aproximado → comparar também a ordem das linhas.
- Venda marcada só na sessão seguinte à contagem que já tinha o pagamento → a pergunta da sessão antiga continua. Se a pessoa responder Venda, precisa abrir a venda e ligar as duas em Corrigir.
- Venda marcada depois da última contagem, com o pagamento fora dela → esconde o mesmo tanto da moeda que entrou por outro motivo, até a próxima contagem.

## Open Questions
- O log muda quando um item é vendido na loja? Testar com uma venda real.
