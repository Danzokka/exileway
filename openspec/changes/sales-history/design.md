## Context
A API da GGG não tem histórico de vendas do jogador, e um anúncio que some pode ter sido retirado.

## Goals / Non-Goals
**Goals:** registro confiável.
**Non-Goals:** avisar venda com o jogo fechado sem fonte autorizada; procurar anúncio pelo ID do item.

## Decisions
- **A mesma captura do stash**, com outro tipo de tela.
- **Identificar venda** por item, preço e hora mostrada.
- **A leitura por imagem fica para depois.** O exileway-vision reconhece ícones e os algarismos das pilhas, não texto corrido. O histórico de vendas é texto, então exigiria OCR, uma dependência ou um modelo novo, e não há uma imagem real para medir. Sem leitura, também não há vendas para juntar: a função que evita repetir (2.1) só entra com ela.
- **A venda é um lançamento do livro-caixa**, e não um segundo total. Marcar como vendido grava a venda e o lançamento (a moeda recebida, categoria Venda) no mesmo arquivo e na mesma gravação. O identificador do lançamento sai do da venda: corrigir troca o lançamento, e desfazer, retirar ou apagar o tira. No Livro-caixa essa linha só leva à venda, para os dois não discordarem.
- **O pagamento não conta duas vezes com as contagens do stash.** O saldo da tela Sessão sai só das contagens e não muda. Os totais do Livro-caixa somam só lançamentos, e a pergunta “De onde veio?” é a diferença das contagens menos o que já foi lançado na sessão:
  - venda marcada entre as duas contagens: desconta da diferença por inteiro. Se a moeda entrou e já saiu, o app pergunta para onde ela foi;
  - venda marcada antes da primeira ou depois da última: o app não sabe se a contagem já tinha o pagamento. Ela só abate do que entrou e nunca cria uma saída. A próxima contagem acerta a conta;
  - pagamento que a pessoa já tinha lançado como Venda pela pergunta: ao marcar, ela escolhe entre lançar agora e ligar ao lançamento que existe. O app não escolhe por ela. Um lançamento aceita várias vendas, até a quantidade dele.
- **O item vendido não entra como saída.** O app não sabe quanto ele valia antes. Uma pilha contada no stash continua aparecendo como saída, com a pergunta de sempre.
- **Valor em divine no preço do dia da venda.** Sem preço guardado desse dia, o lançamento fica sem valor e fora do total, como os outros.
- **A hora da venda é a hora em que a pessoa marcou**, e a tela diz isso.
- **Nada sobre o comprador.** Não há campo para ele, e a mensagem de compra do jogo é recusada no lugar do item.

## Risks / Trade-offs
- O histórico do jogo pode mostrar só tempo aproximado → comparar também a ordem das linhas.
- Venda marcada só na sessão seguinte à contagem que já tinha o pagamento → a pergunta da sessão antiga continua. Se a pessoa responder Venda, precisa abrir a venda e ligar as duas em Corrigir.
- Venda marcada depois da última contagem, com o pagamento fora dela → esconde o mesmo tanto da moeda que entrou por outro motivo, até a próxima contagem.

## Open Questions
- O log muda quando um item é vendido na loja? Testar com uma venda real.
