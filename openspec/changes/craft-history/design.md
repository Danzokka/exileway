## Context
O item copiado não traz identificador.

## Goals / Non-Goals
**Goals:** aprender com cada craft.
**Non-Goals:** ler o item sem a pessoa apertar o atalho.

## Decisions
- **Mesma regra de reconhecimento de `craft-or-buy`.**
- **Deduzir a moeda pela mudança** e pedir confirmação quando houver mais de uma.
- **A leitura é a do atalho de craft (Alt+C).** Um aperto, uma leitura. A primeira guarda o item; a seguinte que trouxer mudança vira um passo. Só mudar a qualidade não é um passo.
- **O motor mede as duas versões juntas**, no personagem de agora e no mesmo espaço. Assim, trocar de equipamento entre as leituras não entra na diferença.
- **Uma moeda só é anotada quando nenhuma outra explica a mudança.** Graus (Greater e Perfect) contam como moedas diferentes, então quase todo mod novo pede resposta. Um número só que mudou pode ser Divine ou Chaos. Dois mods novos, ou uma troca junto com outra mudança, não são uma moeda só, e o app diz isso. Mod profanado também fica sem sugestão: o item não diz qual foi o osso.
- **Omen não aparece no item.** A pessoa soma em Corrigir, que aceita várias moedas no mesmo passo.
- **O preço é o da hora do passo**, em divine, guardado com cada moeda possível. Uma moeda que não estava entre elas entra com o preço do dia da correção, e a tela mostra a data. Sem preço, ela aparece pelo nome fora do total.
- **Com dois itens de mesmo nome** (depois de separar), o app pergunta qual é.
- **No cartão, a diferença e a conta da rota se revezam**, para os passos continuarem visíveis. A pergunta "É o mesmo?" da rota vale também para a sequência.
- **A sequência fica na tela Crafts**, em Economia, e em `craft-history.json`. Itens lidos uma vez só ficam até 50.

## Risks / Trade-offs
- Ligar itens diferentes por engano → Desfazer e separar.
