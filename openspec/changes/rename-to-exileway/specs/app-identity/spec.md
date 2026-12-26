## Purpose
Nome com que o app se apresenta e a passagem de quem usava o poe2-lab, sem perder dados.

## ADDED Requirements

### Requirement: Nome ExileWay
O app SHALL se apresentar como ExileWay na janela, no menu Iniciar, na lista de programas do Windows, no instalador e no CLI. O app SHALL mostrar o aviso de que não é afiliado à Grinding Gear Games.

#### Scenario: Instalação nova
- **WHEN** a pessoa instala pela primeira vez
- **THEN** só aparece o nome ExileWay, e a pasta de instalação é `ExileWay`

### Requirement: Passagem sem perda
Ao atualizar do poe2-lab, o instalador SHALL levar builds, configurações, coleta e arte baixada para o ExileWay, e SHALL deixar um só app instalado.

#### Scenario: Atualização pela 0.2.1
- **WHEN** a pessoa aceita a atualização dentro do poe2-lab 0.2.1
- **THEN** o ExileWay abre com o mesmo personagem, as mesmas escolhas e a mesma build seguida
- **AND** o poe2-lab some do menu Iniciar e da lista de programas

#### Scenario: Falha ao copiar
- **WHEN** a cópia dos dados falha
- **THEN** a pasta antiga continua intacta e a pessoa é avisada
