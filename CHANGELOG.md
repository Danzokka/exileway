# Mudanças

## Próxima versão

- Stash: leia uma aba inteira por imagem. Ligue o atalho (Alt+S) e aperte com a aba aberta no jogo, ou cole um print. O app reconhece itens, quantidades e graus nesta máquina, marca o que ficou em dúvida e só guarda depois que você confere.
- Com a sua permissão, o app lê o log do jogo e avisa quando o save ficou para trás: "No jogo: 90. No save: 85". Guarda só nível, morte, área e troca, nunca conversas, e dá para desligar e apagar em Configurações.
- "Atualizar" mostra os botões exatos do Path of Building, espera você salvar e mede sozinho.
- Troque de personagem no topo da barra da esquerda, com classe, nível e data de cada um. Quem já foi medido volta na hora.
- O app percebe sozinho quando você salva no Path of Building e mede de novo. Se o save não mudou, "Atualizar" diz de quando ele é e mostra como trazer o personagem de hoje.
- Alt+X e Alt+C esperam você soltar as teclas antes de copiar o item, e a falha também aparece na janela do app.
- Mercado: preço, gráfico de 7 dias e volume das moedas, runas, essências, omens e gemas brutas, com dados do poe.ninja.
- Stash: ponha o mouse numa pilha no jogo e aperte Alt+X. O app soma tudo em divine, guarda um valor por dia e mostra o que está caindo de preço. Também dá para somar à mão.
- Dano real: escolha o alvo, a distância, o tempo batendo e as condições que você mantém na luta. A conta é do motor do Path of Building, com o ganho medido de cada condição.
- Importar um personagem por link ou código do Path of Building, e abrir o personagem do app no Path of Building ou copiar o código dele.
- Escolha o modelo do assistente, no painel e em Configurações. O Claude Code começa no Sonnet.
- Telas refeitas para janela maximizada, com até três colunas.
- Preço nos itens comparados e preço máximo da busca em campos novos, com o ícone da moeda.
- Mudar uma opção da busca de upgrades não apaga mais o resultado anterior.
- "Medir um item" abre na própria tela.
- Ícones novos de Personagem, Equipamento, dano, Mercado e Stash.
- Assistente: depois de um erro ou de Parar, a pergunta da fila espera você enviar ou descartar, mesmo que outra conversa termine. Desfazer a exclusão de uma conversa traz a pergunta dela de volta.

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
