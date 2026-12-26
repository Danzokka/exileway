## Context
A tela Personagem já mostra o maior golpe que cada elemento permite. O log diz quando o personagem morreu, em que área e o nível dela, e nada sobre o golpe. O dano por tipo só existe na janela Death Recap do jogo, que é texto na tela.

## Goals / Non-Goals
**Goals:** aprender com a morte sem digitar nada; digitar só melhora a resposta.
**Non-Goals:** culpar um inimigo ou um golpe que o jogo não citou; ler a tela sem um aperto de tecla.

## Decisions
- **O app faz a parte dele antes** (pedido do dono do projeto, 26/12/2026). A tela abre na morte mais nova, já medida; o golpe digitado fica recolhido embaixo, e a imagem, quando existir, só preenche os mesmos campos.
- **Ponto fraco, nunca causa.** `weak_point`, em `engine/calc.lua`, dá o maior golpe de cada tipo contra um monstro comum sem penetração, o mesmo alvo de `hit`. A tela diz que isso não prova o que matou.
- **O que mais levanta.** Usa a mesma lista e os mesmos limites de `hit`. O maior golpe sobe a cada ponto, então o limite de cada defesa é também a menor mudança que dá o ganho inteiro; o teste confere que um ponto a menos dá menos.
- **Dano dos monstros**: `data.monsterDamageTable`, em `Data/Misc.lua` do Path of Building, traz o dano base por nível, dos dados do jogo (333,78 no nível 80). A tela diz quantas vezes o ponto fraco aguenta esse valor e que skills, raros e bosses o multiplicam. Os multiplicadores de boss do Path of Building são estimativa dele e não entram. Sem o nível na tabela, não há comparação.
- **Só a morte mais nova é medida**, com o build ligado ao personagem que morreu. Uma antiga seria medida com o personagem de hoje, e o número enganaria. Se o nível do log e o do save diferem, a tela diz os dois.
- **Uma conta por save.** Outra morte com o mesmo save, skill e versão do app reaproveita a conta e nem abre o motor. Quando precisa medir, usa o motor à parte dos outros personagens, para o atalho do jogo não esperar, e o fecha em seguida. Medido nesta máquina: cerca de 4 s para abrir, 1 s de conta, um núcleo e 350 MB só nesse tempo. Se falhar, tenta uma vez só, e a tela mostra o motivo e o botão de tentar de novo.
- **`deaths.json`, à parte do log**: a chave é a hora da morte. Guarda as 200 mais novas e sai junto quando a pessoa apaga o que veio do log. O golpe digitado fica com a morte, com o build e o nível que fizeram a conta.
- **Um aviso por morte, sem som no começo.** É um tipo a mais em Avisos e segue as regras de lá: ilha com o app na frente, Windows sem tirar o foco com ele atrás, e mortes seguidas viram um aviso só. O clique abre aquela morte. Só vale para o que acontece com o app aberto.
- **Um campo por tipo de dano.** O recap separa por tipo, e um golpe pode ter mais de um. A vida e o escudo são gastos uma vez só pelo golpe inteiro.
- **Quem calcula é o motor.** `hit`, em `engine/calc.lua`, usa `calcs.takenHitFromDamage` e `calcs.reducePoolsByDamage`, as mesmas funções do maior golpe da tela Personagem. Para saber a parte de cada defesa, o motor refaz o golpe sem nenhuma e as devolve uma por vez: resistência, armadura, redução de dano e o resto. A soma fecha com o total; a parte de cada uma depende dessa ordem, e a tela diz isso.
- **Antes ou depois é escolha da pessoa.** Com “depois”, o motor procura o menor golpe que chegaria com aquele valor. O padrão é “depois”, por ser o que o cabeçalho “Taken” sugere, e a suposição fica sempre na tela.
- **Evasão, bloqueio e desvio são chances**: aparecem à parte e não entram na redução.
- **Menor mudança, uma por vez.** Resistência até o máximo do personagem; quando já está nele, a resistência máxima; armadura, vida, escudo e mana até o maior mod que o banco do Path of Building dá a um item. Sem esse limite, “mais vida” resolveria qualquer golpe. Quando nenhuma basta, cada uma diz quanto ainda faltaria.
- **Ninguém é culpado.** O alvo é um monstro comum, sem penetração. A tela Personagem usa o alvo do Path of Building, que no padrão é um pináculo com 3% de penetração, e por isso dá um maior golpe um pouco menor.
- **Efeitos temporários**: o app lista só os que mudariam aquele golpe, medindo cada condição, buff, frasco e charm do build.

### O que o valor do recap significa
Pesquisa de 25/12/2026. **Não está resolvido.**
- O [anúncio oficial](https://www.pathofexile.com/forum/view-thread/4021629) diz que, para cada tipo de dano recebido, dá para ver a porcentagem que foi mitigada. Não diz se o número ao lado é antes ou depois, e nenhuma resposta da equipe no tópico trata disso.
- Guias de terceiros ([GameRiv](https://gameriv.com/path-of-exile-2-death-recap-guide/), [Gamingcy](https://gamingcy.com/blog/poe-2-death-recap)) descrevem o total e a duração, o dano por tipo, a porcentagem mitigada, o número de golpes, quem bateu e os efeitos ativos. O segundo cita o cabeçalho “Taken 592 Damage In 0.4 Seconds”, que sugere depois das defesas, mas nenhum afirma isso.
- Como confirmar no jogo: numa morte de um golpe só, digite o valor nas duas opções e veja em qual delas o golpe gasta a vida e o escudo que você tinha. A porcentagem mitigada do recap também tem de bater com a do app.

### Contas feitas à mão
Guerreiro de `tests/classes/warrior.xml`: 1970 de vida, 22 de escudo, 223 de armadura, 10% de fogo, 33% de frio, 5% de raio e 0% de caos.
- Físico, 2100: a armadura tira 223 ÷ (223 + 10 × 2100) = 1,05%, ou 22. Passam 2078, e faltam 2078 − 1992 = 86.
- Fogo, 2300: 10% tiram 230. Passam 2070, e faltam 78. Para caber em 1992 é preciso 13,4%, ou +4 pontos inteiros.
- Frio, 3000: 33% tiram 990, passam 2010 e faltam 18. Raio, 2200: 5% tiram 110, passam 2090 e faltam 98.
- Caos, 1900: o escudo é gasto em dobro, então 22 seguram 11, e a vida perde 1889. Sobram 81.

### Leitura da imagem
`exileway-vision` compara ícones e algarismos na fonte e no tamanho da quantidade do stash (`glyphs.txt`, quadrado de 53 pixels em 1080p). O recap é texto corrido, em outra fonte e outro tamanho, e não há imagem real dele para calibrar nem medir. Hoje o app não lê o recap, e a tela não promete isso.

**Plano.** Com o recap aberto, um aperto de tecla tira uma imagem só da janela do jogo, como no stash: um aperto, uma leitura, nada contínuo. O app acha as linhas de dano e preenche os campos da morte mais nova, com o valor incerto marcado. A pessoa confere e calcula. A imagem não é guardada nem enviada.

**O que falta:** um leitor de texto e pelo menos uma imagem real, de preferência uma em 1920×1080 e outra em 2560×1440, com o jogo em inglês. Ela também mostra se há porcentagem ao lado do valor, o que ajuda a saber se ele é antes ou depois das defesas.

| | `Windows.Media.Ocr` | Leitor por modelo em `exileway-vision` |
|---|---|---|
| O que é | Leitor de texto do próprio Windows 10 e 11, no computador, sem rede | Comparar cada letra com um modelo, como já se faz com os algarismos do stash |
| Dependência | Nenhuma nova: mais um recurso da biblioteca `windows`, que o app já usa | Nenhuma |
| Resultado | Linhas e palavras com posição. A documentação não traz nota de confiança, então o incerto teria de sair de outra conferência, como a soma com o total | Nota por letra, então o incerto sai marcado, como no stash |
| Fonte e tamanho | Não depende de calibrar | Precisa da fonte do recap e de medir em cada resolução; largura variável é mais difícil que os algarismos de hoje |
| Idioma | Precisa do pacote de OCR do idioma no Windows; pode faltar, e instalar pede administrador | Só os nomes dos cinco tipos e os algarismos |
| Risco | A [documentação](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr) diz que programas de computador só têm suporte com identidade de pacote, e o instalador do app não dá uma. Programas comuns como o [winocr](https://github.com/GitHub30/winocr) usam o leitor sem falar nisso, mas funcionar sem suporte pode acabar numa atualização | Um patch que mude a fonte quebra a leitura |
| Testar no Linux | Não dá | Dá, com a imagem de exemplo |

**Escolha, a confirmar:** tentar primeiro o do Windows, num programa pequeno, sem identidade de pacote e com uma imagem real. Se ele não abrir ou errar valores, fazer o leitor por modelo só com os algarismos e os cinco nomes. Nenhum dos dois entra sem medir, com a régua do stash: 98% dos valores certos ou marcados como incertos.

## Risks / Trade-offs
- O recap soma os golpes da janela e o dano por tempo → a conta trata tudo como um golpe só, e a tela explica que, com vários golpes, a armadura segurou mais.
- O recap não diz com quanta vida a pessoa estava → a conta supõe tudo cheio e, quando o golpe sozinho não mataria, diz isso.

- O save pode ser mais velho que a morte → a tela mostra a data dele e a diferença de nível; troca de item sem salvar não dá para ver.
- Uma morte com o app fechado é medida só quando ele abre, com o save daquela hora.

## Open Questions
- O valor do recap é antes ou depois das defesas? Ver acima; falta conferir no jogo.
