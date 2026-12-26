## Context
A tela Dano real já mede alvo, distância, condições e mana, mas com cada condição ligada ou desligada o tempo todo.

## Goals / Non-Goals
**Goals:** aproximar o número do que acontece na luta; explicar a diferença para o Path of Building.
**Non-Goals:** escrever outro motor de dano; ler o dano na tela ou na memória do jogo.

## Decisions
- **O motor do Path of Building calcula cada estado; o app calcula o tempo.** Só os estados que aparecem na luta são medidos, e cada um uma vez.
- **Sem sorteio.** Usar valores médios; o mesmo personagem dá sempre o mesmo resultado.
- **Duração e recarga vêm dos dados do motor**; o que ele não tiver a pessoa informa.

## Risks / Trade-offs
- Muitas combinações de estados deixam a tela lenta → no máximo três efeitos indo e voltando, o que dá até 16 estados por luta. O quarto fica sempre ativo, como o Path of Building conta, com aviso na linha dele. O que já foi medido fica guardado enquanto o build não muda.
- Um gráfico bonito passa certeza falsa → suposições sempre ao lado do resultado.

## O que o motor expõe (tarefa 1.1)
Levantado no Path of Building 0.26.0 que o app usa.

| Efeito | Duração | Recarga | Chance | De onde |
| --- | --- | --- | --- | --- |
| Skills ativas (586 gemas) | 165 têm | 125 têm | não | `skillData.duration` e `skillData.cooldown`, com os mods do personagem. Só 34 têm as duas |
| Marcas | 8 s | 0,5 s ou 6 s | não | Sniper's Mark, Freezing Mark, Voltaic Mark, Bloodhound's Mark |
| Buffs com duração | 4 a 12 s | quase nunca | não | Pain Offering, Soul Offering, Elemental Conflux, Scavenged Plating e outros |
| Buffs só com recarga | não | 2 a 15 s | não | Barrage, Demon Form, Sigil of Power, Runic Tempering |
| Buffs reservados, como heralds | não têm | não têm | não | ficam ativos enquanto há Spirit |
| Frascos e charms | sim | não | não | duração, cargas por uso e carga máxima do item: dá para saber quantos usos cabem |
| Cargas (Power, Frenzy, Endurance) | 15 s, com mods | não | não | `PowerChargesDuration`; não diz quanto demora para ganhar |
| Condições da aba Config (499) | não | não | não | nenhuma tem campo de tempo; 13 citam segundos só no texto de ajuda |
| Crítico, acerto e ailments | já entram pela média | | sim | `CritChance`, `HitChance`, `IgniteChanceOnHit`. O Ignite já conta o tempo que as chances mantêm |

O que o app faz com isso:
- Vai e volta sozinho só o que tem duração e recarga. Com recarga menor que a duração, a marca é renovada e não cai.
- Buff só com duração, ou só com recarga, fica sempre ativo, como no Path of Building, e a pessoa pode mudar.
- Frasco e charm ligados no Path of Building são usados em sequência até as cargas do começo acabarem. As cargas ganhas na luta ficam de fora.
- O frasco de mana é usado quando a recuperação inteira cabe.
- Condição sem tempo no motor fica sempre ativa até a pessoa dizer quanto dura. O texto de ajuda não é lido: não é dado.
- A recarga conta a partir do uso. Lançar o buff não toma tempo de ataque; para isso existe o tempo batendo.
- O buff que vem de um item fica sempre ativo e não aparece na lista, porque o motor recria o grupo dele.

## Vida do alvo
`data.monsterLifeTable` traz a vida básica de um monstro comum por nível, e só. O motor não traz a vida de bosses: `Bosses.lua` tem armadura e evasão, e `mapLevelBossLifeMult` vale 1 em todos os níveis. Também não há multiplicador por raridade. Usar a tabela para um boss daria um número errado, então a vida é só a que a pessoa informa. Sem ela, a luta tem a duração escolhida na tela.

## Conta à mão (tarefa 1.2)
Builds fictícios de nível 80, contra o pináculo de nível 82: 50% de resistência e 8.063 de armadura. As contas estão no teste `three_skills_match_the_arithmetic_done_by_hand`, com tolerância de 0,3% por causa dos arredondamentos do motor.

| Skill | O que conta | Conta | Na mão | Motor |
| --- | --- | --- | --- | --- |
| Ice Strike | golpe | 84,5 de arma × 1,54 × 1,36 = 177. Físico 20% com 75% de redução, frio 80% × 1,2 com 50%, raio extra 5% × 1,2 com 50%. Crítico × 1,1504, acerto 94%, 2,5676 por segundo | 275,2 | 275,2 |
| Incinerate | dano por tempo | 175,23 × 1,26 × 1,3 × 0,5 = 143,5, mais 22,2 do Ignite que 2,77% de chance por acerto mantém | 165,7 | 165,7 |
| Sunder | cada uso | (111 + 195 × 1,3) ÷ 2 × 4,89 × 1,25 × 2,06 = 2.294,8. A armadura tira 8.063 ÷ (8.063 + 10 × dano). Crítico 4,6%, acerto 92% | 1.655,7 | 1.655,8 |

O número da Sunder no Path of Building é por uso. A simulação multiplica pelos usos por segundo do motor, 1 ÷ (1 ÷ 1,2 + 0,7) = 0,652, e dá 1.080 por segundo. Quando o motor não dá o ritmo, a pessoa informa.

## Tempo de resposta (tarefa 2.1)
Medido com os dez builds fictícios, em compilação de desenvolvimento, com o motor já aberto:

| Pedido | Estados | Tempo |
| --- | --- | --- |
| Primeira luta | 2 | 338 a 464 ms |
| A mesma luta, ou só o tempo batendo mudou | 0 novos | até 1 ms |
| Três efeitos indo e voltando | 16 | 743 a 858 ms |
| Efeito de cada suposição, com três indo e voltando | até 48, 16 já medidos | 7 a 1.258 ms |

## Open Questions
Nenhuma. As duas que havia estão respondidas em "O que o motor expõe" e "Vida do alvo".
