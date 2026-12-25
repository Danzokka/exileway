# Mudanças

## 0.2.2

- O app agora se chama ExileWay. A atualização leva o seu personagem, as builds e as escolhas.
- Telas novas: Trilha, Personagem, Equipamento, Gemas, Árvore, Atlas, E se, Fila de upgrades e Comparar. A barra da esquerda recolhe com Ctrl+B, e Ctrl+K busca telas e itens.
- Cada mod mostra tier, faixa e se é prefixo ou sufixo; cada peça mostra qualidade e runas.
- O caminho de melhorias mede um passo em cima do outro, e o E se liga e desliga cada um.
- Assistente num painel à direita, em qualquer tela (Ctrl+J): mostra cada teste enquanto roda, guarda as conversas, aceita fila de perguntas e propõe mudanças que só entram no E se quando você aprova.
- Logo, cores e ícones novos.
- E se: troque vários suportes de uma vez, com cada candidato já medido no soquete, e mude um mod da peça que você usa.
- Comparar mostra um anel no lugar de cada um dos seus dois, com qualidade, runas e o ganho no topo.
- O que exige atributo que você não tem diz quanto falta, e o que é só conferência no Path of Building não se mistura com compra.
- O overlay abre com um veredito e os dois números que decidem: DPS e vida efetiva.
- Medir um item do jogo: passe o mouse nele e aperte Alt+X. O resultado aparece sobre o jogo, sem tirar o foco dele. O atalho pode ser trocado ou desligado em Configurações.
- Ideia de craft: com o mouse no item, Alt+C mostra os próximos passos, quanto cada mod rende no seu personagem e o preço das moedas no poe.ninja.
- Medir um item depois de um teste no E se comparava com o personagem do teste. Agora compara sempre com o seu.
- O E se avisa quando um mod não foi entendido ou o item não cabe no espaço escolhido.
- Tirar itens da lista pode ser desfeito.
- O app não acompanha mais tudo o que você copia: ele copia e lê uma vez a cada aperto do atalho, como a GGG pede.
- No terminal, `poe2lab` virou `exway`. Se você usa o MCP, troque o caminho para `ExileWay\exway.exe`. As mensagens do terminal agora são em inglês, e a pasta do app só pode ser indicada por `EXILEWAY_ROOT`.
- Links que não são https, vindos de uma build baixada, não aparecem nem abrem.

## 0.2.1

- O retrato não encosta mais no nome em janelas estreitas.
- `poe2lab --version`.

## 0.2.0

- Serve para qualquer personagem: escolha o build do Path of Building e a build que você segue.
- Compras: mede quanto cada mod rende no seu personagem e abre uma busca só no trade, com pesos.
- Comparar itens: cole ou copie do jogo e do trade, e cada um é medido no Path of Building.
- Assistente: pesquisa builds e itens com o Claude Code ou o Codex que você já usa.
- `poe2lab` no terminal ganhou `upgrades`, `rate`, `lookup`, `ask` e `mcp`.
- O app se atualiza sozinho pelas releases do GitHub.
- Saiu a importação direta pela conta: use a do Path of Building e salve. A GGG não permite que um app use o login de outro.
