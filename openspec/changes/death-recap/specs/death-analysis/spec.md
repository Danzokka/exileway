## Purpose
As mortes da pessoa, com o que o app sabe sozinho, e a explicação de um golpe, com o papel de cada defesa do personagem.

## ADDED Requirements

### Requirement: Mortes sem digitar
Cada morte de um personagem da pessoa no log SHALL virar uma entrada, da mais nova para a mais antiga, com hora, área e nível dela, nível do personagem, tempo na área e mortes na mesma área. A mais nova SHALL já vir aberta.

#### Scenario: Morte de alguém do grupo
- **WHEN** o log registra a morte de outro jogador
- **THEN** ela não aparece

#### Scenario: Sem permissão
- **WHEN** a leitura do log não foi permitida
- **THEN** a tela diz o que falta e tem o botão que permite

### Requirement: Ponto fraco medido sozinho
Na morte mais nova, o app SHALL medir sem ação da pessoa o maior golpe de cada tipo que o personagem aguenta, o tipo mais fraco, as resistências abaixo do máximo, as chances de evadir, bloquear e desviar e o que mais levanta o tipo mais fraco. O app MUST dizer que isso não prova a causa da morte e MUST NOT citar golpe ou inimigo que não conhece.

#### Scenario: Personagem muda depois
- **WHEN** a pessoa troca de equipamento e abre a morte antiga
- **THEN** os números são os do personagem daquele dia

#### Scenario: Save de outro nível
- **WHEN** o nível do save é diferente do nível no log
- **THEN** a tela mostra os dois

#### Scenario: Nível da área sem dado de monstro
- **WHEN** os dados do Path of Building não trazem o dano do nível da área
- **THEN** o app não compara

### Requirement: Aviso da morte
Depois de uma morte com o app aberto, o app SHALL dar um aviso que abre aquela morte, sem tirar o foco do jogo, num tipo próprio que a pessoa pode desligar.

#### Scenario: Duas mortes seguidas
- **WHEN** a pessoa morre duas vezes antes de ver o aviso
- **THEN** há um aviso só, com o número e a última área

### Requirement: Informar o golpe
A pessoa SHALL poder completar uma morte com o tipo e o valor do dano, digitados ou lidos por um atalho de imagem com o recap aberto, conferindo antes de calcular. Esse passo SHALL vir recolhido, e o resultado SHALL ficar com a morte.

#### Scenario: Voltar à morte
- **WHEN** a pessoa abre de novo uma morte que já completou
- **THEN** o golpe e o resultado estão lá

#### Scenario: Leitura incerta
- **WHEN** o valor não foi lido com segurança
- **THEN** ele aparece marcado para corrigir

### Requirement: O que evitaria
O app SHALL mostrar quanto cada defesa reduziu e as menores mudanças que deixariam a pessoa viva.

#### Scenario: Nenhuma basta
- **WHEN** nenhuma mudança sozinha evita a morte
- **THEN** o app mostra quanto faltaria

### Requirement: Suposições
O app SHALL dizer se o valor do recap é antes ou depois das defesas e o que supôs.

#### Scenario: Efeito temporário
- **WHEN** a pessoa estava com um efeito ativo
- **THEN** ela pode ligá-lo na conta
