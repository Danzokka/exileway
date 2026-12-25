## ADDED Requirements

### Requirement: Dano ao longo da luta
O app SHALL mostrar o dano por segundo ao longo do tempo, com abertura, meio e fim, a partir da duração e da recarga de cada efeito.

#### Scenario: Efeito que acaba
- **WHEN** um efeito dura 4 s e recarrega em 10 s
- **THEN** o gráfico mostra a queda quando ele acaba e a média considera os dois trechos

#### Scenario: Mana insuficiente
- **WHEN** a mana acaba antes do fim
- **THEN** o dano cai a partir daquele ponto

### Requirement: Suposições à mostra
O app SHALL listar o que supôs e o que o motor conta sempre, com o efeito de cada suposição no resultado.

#### Scenario: Condição rara
- **WHEN** o motor conta sempre um bônus que só vale às vezes
- **THEN** a pessoa vê o aviso e pode definir quanto tempo ele fica ativo

#### Scenario: Tempo que o motor não sabe
- **WHEN** o Path of Building não traz a duração de um efeito ou a vida do alvo
- **THEN** o app diz isso e usa só o valor informado pela pessoa, sem estimar

#### Scenario: Efeitos demais indo e voltando
- **WHEN** mais de três efeitos vão e voltam na mesma luta
- **THEN** os que passam do limite contam como sempre ativos, com aviso

### Requirement: Resultado é simulação
O app SHALL chamar o resultado de simulação e MUST NOT apresentá-lo como dano medido no jogo.

#### Scenario: Comparar com o jogo
- **WHEN** a pessoa informa a vida do alvo e o tempo que levou
- **THEN** o app mostra a diferença e quais suposições mais a explicam, sem afirmar a causa
