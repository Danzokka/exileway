## Context
A ilha mostra um aviso por vez e guarda os últimos vinte.

## Goals / Non-Goals
**Goals:** chegar na hora sem atrapalhar.
**Non-Goals:** avisar venda da loja sem sinal confiável.

## Decisions
- **Notificação do Windows sem o texto da conversa.**
- **Sons curtos do próprio app**, gerados na página, sem arquivo nem licença. A notificação do Windows vai muda, porque o som dela não deixa escolher o volume.
- **Sem plugin novo.** A notificação usa a biblioteca `windows` que o app já tem; o plugin do Tauri não diz quando a pessoa clica.
- **A página decide, o Rust lê o log.** Com a janela escondida os temporizadores da página quase param, então o Rust lê o log a cada 5 segundos, só com a permissão que já existe. O que aconteceu com o app fechado não vira aviso.
- **Avisos juntos.** Entram no mesmo aviso os que chegam em até um minuto do primeiro ou enquanto ele não foi visto, com um som por minuto. Só estes quatro tipos se juntam: os de Desfazer ficam separados.
- **O contador não repete o aviso.** O que foi para o Windows só entra na lista da ilha, com o número de não vistos.
- **Silenciar tira só o som.** A notificação continua aparecendo.
- **Alvo por liga**, conferido quando o app lê os preços, sem pedido a mais. Definir um alvo liga o tipo, porque sem isso ele não avisaria.
- **Versão nova** usa a procura que o app já faz ao abrir e a cada 6 horas.

## Risks / Trade-offs
- Aviso demais faz a pessoa desligar tudo → só pedido de compra e versão nova ligados no começo.
