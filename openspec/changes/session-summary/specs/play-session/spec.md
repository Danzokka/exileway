## Purpose
O que aconteceu entre abrir e fechar o jogo, a partir dos eventos do log.

## ADDED Requirements

### Requirement: Abrir com o jogo
A opção SHALL vir desligada. Ligada, o app SHALL ficar na bandeja e, quando o jogo abrir, mostrar a janela ou só preparar o overlay, como a pessoa escolher.

#### Scenario: Jogo abre
- **WHEN** a pessoa escolheu só o overlay
- **THEN** os atalhos funcionam e a janela não aparece

### Requirement: Resumo
A sessão SHALL mostrar mapas por hora, tempo por mapa, tempo no hideout, mortes e níveis.

#### Scenario: Jogo fechado
- **WHEN** a pessoa fecha o jogo
- **THEN** o resumo fica disponível

#### Scenario: Queda de conexão
- **WHEN** a pessoa volta em poucos minutos
- **THEN** a sessão continua a mesma

### Requirement: Depois de uma morte
O app SHALL mostrar a área e as defesas mais fracas do personagem e SHALL dizer que o log não informa o que matou.

#### Scenario: Morte num mapa
- **WHEN** o log registra a morte
- **THEN** a tela mostra nível da área, defesas e o aviso
