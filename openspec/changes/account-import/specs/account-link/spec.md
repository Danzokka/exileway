## Purpose
Conexão autorizada com a conta do jogo, para ler personagem e stash pelo caminho oficial.

## ADDED Requirements

### Requirement: Login oficial
O app SHALL usar só o login oficial da GGG, com cadastro próprio, e MUST NOT pedir senha, usar cookie de sessão nem o cadastro de outro programa.

#### Scenario: Conectar
- **WHEN** a pessoa conecta a conta
- **THEN** o navegador abre a página da GGG e ela vê o que está permitindo

#### Scenario: Desconectar
- **WHEN** a pessoa desconecta
- **THEN** o acesso guardado é apagado

### Requirement: Personagem atual
Com a conta ligada, o app SHALL trazer o personagem escolhido e medi-lo sem apagar os builds existentes.

#### Scenario: API fora do ar
- **WHEN** a GGG não responde
- **THEN** o app continua com o que tem e diz a data
