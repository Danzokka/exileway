# Roteiro de teste no Windows

Leva umas duas horas, com o jogo aberto a partir da parte 3. Faça na ordem: cada parte usa o que a anterior deixou pronto. Marque o que passou e, no que falhar, anote a versão, a tela e o que apareceu. Pode mandar print, mas confira antes se não aparece conversa nem o nome da sua conta.

**O instalador:** no PR, em Checks → release → Summary → Artifacts, baixe `setup`. Ele não é assinado, então o Windows avisa: clique em Mais informações e em Executar assim mesmo.

**Antes:** faça uma cópia da pasta `%LOCALAPPDATA%\Programs\ExileWay` (ou `PoE2Lab`, se ainda for a antiga). O jogo precisa estar em inglês.

O GitHub já instala o app num Windows, numa pasta com acento, mede um build e desinstala. O roteiro é para o que só dá para ver na tela e com o jogo.

## 1. Instalar e atualizar (15 min)
- [ ] Instale por cima da versão que você usa. O personagem, os builds, as conversas e as escolhas continuam lá.
- [ ] O instalador aparece no idioma do Windows.
- [ ] Abra o app uma segunda vez: aparece a janela que já estava aberta, e não outra.
- [ ] Configurações → Idioma → Seguir o sistema: o app usa o idioma do Windows.
- [ ] As 27 telas do menu abrem sem ficar em branco.
- [ ] Só se puder usar outra conta do Windows, sem personagem: Ver com um personagem de exemplo abre o app e o guia. Anote quanto demorou a primeira medição.

## 2. Personagem (10 min)
- [ ] No Path of Building, mude algo e salve: o app mede de novo sozinho.
- [ ] Troque de personagem no topo da barra da esquerda e volte: os números são os mesmos de antes.
- [ ] Atualizar → siga os botões do Path of Building: os nomes dos botões são os mesmos que você vê.
- [ ] Salve um build com acento no nome, como “Invocação 90”: ele abre e é medido.
- [ ] Se você usa Custom Modifiers no Path of Building: o ganho de um mod testado no app não é zero.

## 3. Atalhos e cartão sobre o jogo (25 min)
- [ ] Alt+X com o mouse num item: o cartão aparece e o jogo continua com o foco.
- [ ] O que estava copiado antes volta: copie um texto, aperte Alt+X e cole em outro lugar.
- [ ] Alt+X dez vezes seguidas numa pilha do stash: `cache\shortcut.log`, na pasta do app, mostra `copied` em todas.
- [ ] Segure o atalho por dois segundos: mede uma vez só.
- [ ] Alt+C num item raro: rotas, preços e o que cada moeda pode tirar. Feche com o X e clicando fora.
- [ ] Alt+C antes e depois de usar uma moeda barata: o cartão mostra os mods que entraram e saíram, e a tela Crafts guarda o passo.
- [ ] Perguntar, no cartão: a janela do app vem para a frente com a pergunta pronta, sem enviar.
- [ ] Repita o Alt+X em tela cheia sem borda e em janela.
- [ ] Se tiver dois monitores, ou escala de 125% ou 150%: o cartão aparece perto do mouse, inteiro.
- [ ] Texto do app em 150%: o cartão cabe na tela ou rola inteiro.
- [ ] Desligue o atalho em Configurações: apertar não faz nada.
- [ ] Mude o jogo para português e meça um item: o app explica que precisa do inglês. Volte para o inglês.

## 4. Log do jogo e sessão (30 min, jogando)
- [ ] Configurações → Log do jogo: permita a leitura. O seu personagem aparece com o nível certo.
- [ ] Faça três mapas e entre no hideout entre eles. Sessão mostra três mapas e tempos que fazem sentido.
- [ ] Volte ao mesmo mapa pelo portal: não conta outro mapa.
- [ ] Se morrer: um aviso sem som aparece uma vez, sem tirar o foco do jogo nem travar a imagem, e o clique abre Entender a morte naquela morte, com a área certa e já medida. Tire um print do **Death Recap** inteiro, copie os números em “Tem o Death Recap?” e anote o tamanho da tela.
- [ ] Se subir de nível: o app avisa que o save ficou para trás.
- [ ] Atalho da área (defina um em Configurações): mostra a área em que você está.
- [ ] Feche o jogo: o app avisa que a sessão terminou.

## 5. Stash, dinheiro e vendas (20 min)
- [ ] Ligue o Alt+S e aperte com a aba de moeda aberta: compare os itens e as quantidades. Repita com gemas e essências.
- [ ] Some três pilhas à mão e compare com o total do app.
- [ ] Leia a mesma aba no começo e no fim da sessão: Sessão mostra o que entrou e o que saiu.
- [ ] Livro-caixa → Exportar CSV: abre no Excel com colunas, acentos e números certos.
- [ ] Vendas: confirme a sua conta e ligue. Compare os anúncios lidos com a sua loja. Tire um item, espere uma leitura (ele vira vendido), ponha de volta e espere outra (a venda é descartada).
- [ ] Venda um item, se der, e tire um print do histórico de vendas do jogo.

## 6. Avisos, bandeja e início com o Windows (15 min)
- [ ] Com o jogo na frente, receba um pedido de compra: a notificação aparece, com som, e o jogo não perde o foco.
- [ ] Clique na notificação: abre a tela certa. Repita pela central de notificações.
- [ ] Silenciar por uma hora: não toca.
- [ ] Configurações → Junto com o jogo: ligue a bandeja, feche a janela e abra pelo ícone.
- [ ] Troque o idioma: o menu da bandeja muda na hora.
- [ ] Ligue Abrir com o Windows e reinicie: o app abre uma vez só.
- [ ] Parado na bandeja, o Gerenciador de Tarefas mostra menos de 1% de CPU.

## 7. Leitura e teclado (10 min)
- [ ] Alto contraste do Windows ligado: o app acompanha e tudo continua visível.
- [ ] Narrador (Ctrl+Win+Enter): o menu, um botão e as passivas da Árvore, com as setas, são lidos com nome.

## 8. Assistente, com a sua conta (15 min)
- [ ] Pergunte “o que está segurando o meu dano?”. A resposta usa os números do app e diz o que leu.
- [ ] Peça uma mudança: ela só entra no E se depois que você aprova.
- [ ] Aperte Parar no meio de uma resposta: para, e a pergunta seguinte funciona.
- [ ] Feche o app no meio de uma resposta: no Gerenciador de Tarefas não fica nenhum `claude`, `codex` ou `node` aberto por ele.
- [ ] Crafts da liga → Guia de um vídeo: monte um guia, confira os nomes e os minutos com o vídeo e siga um passo no Alt+C.

## 9. Por último: desinstalar
- [ ] O desinstalador aparece no idioma do Windows, remove o app e a abertura automática. O que você guardou (builds, histórico, livro-caixa e as escolhas de Configurações) continua na pasta.

## O que mandar de volta
Os itens que falharam, os prints do Death Recap, do histórico de vendas e das abas especiais do stash, e o `shortcut.log` se a cópia falhar.
