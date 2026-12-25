## Context
`notes.json` tem ações presas ao nome da skill. Coleta, mods e suportes já são medidos para qualquer personagem.

## Goals / Non-Goals
**Goals:** o app servir para a comunidade, e não para um personagem.
**Non-Goals:** escrever guia de cada classe; recomendar meta.

## Decisions
- **Nota é dado com condição**, com campos `when`, `source` e `patch`.
- **Um build por classe na suíte**, fictício e gerado do zero, em `crates/exileway-core/tests/classes`.
- **Minions, dano por tempo e skills sem ataque** entram nos testes, porque o DPS vem de outros campos do motor.

## Risks / Trade-offs
- O DPS principal pode vir zerado em certas skills → escolher a medida certa por tipo de skill e dizer qual foi usada.

- Uma nota sem fonte conhecida pode estar errada → ela aparece com "sem fonte" e "não conferida nesta versão".

## Resolved Questions
- **Medida principal:** é o `CombinedDPS` do Path of Building, e o motor diz o que ele conta em `measure`: golpe (`hit`), dano por tempo (`dot`), cada uso (`use`), um totem (`totem`), um minion (`minion`) ou nada (`none`).
- **Dano por tempo:** já entra no `CombinedDPS`. Quando o Path of Building mostra a skill por uso e o uso não causa dano, vale o `TotalDotDPS`.
- **Minion:** quando o jogador não causa dano, vale o dano de um minion.
- **Skill com o dano em outra parte** (totem, balista, herald): o motor testa as partes e usa a de maior dano, sem mudar o build.
- **Skill principal sem dano:** o app avisa e a pessoa escolhe outra em Gemas. A escolha fica nas configurações do app, por build.
