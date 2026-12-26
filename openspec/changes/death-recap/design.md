## Context
A tela Personagem já mostra o maior golpe que cada elemento permite.

## Goals / Non-Goals
**Goals:** aprender com a morte.
**Non-Goals:** culpar um inimigo que o jogo não citou.

## Decisions
- **Digitar vem primeiro**; a imagem só preenche os mesmos campos.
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
`exileway-vision` compara ícones e algarismos na fonte e no tamanho da quantidade do stash (`glyphs.txt`, quadrado de 53 pixels em 1080p). O recap é texto corrido, em outra fonte e outro tamanho, e não há imagem real dele para calibrar nem medir. Reconhecer esse texto pediria um OCR ou modelo novo, o que esta change não traz.

## Risks / Trade-offs
- O recap soma os golpes da janela e o dano por tempo → a conta trata tudo como um golpe só, e a tela explica que, com vários golpes, a armadura segurou mais.
- O recap não diz com quanta vida a pessoa estava → a conta supõe tudo cheio e, quando o golpe sozinho não mataria, diz isso.

## Open Questions
- O valor do recap é antes ou depois das defesas? Ver acima; falta conferir no jogo.
