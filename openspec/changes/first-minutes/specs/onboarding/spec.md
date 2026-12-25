## Purpose
Caminho entre baixar o app e ver o primeiro número do próprio personagem.

## ADDED Requirements

### Requirement: Instalador próprio
O instalador SHALL ter a identidade do ExileWay, mostrar o andamento e manter a instalação silenciosa usada pela atualização.

#### Scenario: Atualização
- **WHEN** o app se atualiza
- **THEN** nenhuma janela do instalador aparece

#### Scenario: Falha
- **WHEN** a instalação falha
- **THEN** a versão anterior continua funcionando

### Requirement: Primeiro resultado
A primeira abertura SHALL levar a pessoa a trazer um personagem e ver uma melhoria medida, e SHALL oferecer um personagem de exemplo, marcado como exemplo.

#### Scenario: Sem Path of Building
- **WHEN** a pessoa não tem o Path of Building
- **THEN** ela pode colar um link ou usar o exemplo

### Requirement: Confiança
A página de download SHALL explicar o aviso do Windows enquanto o instalador não for assinado.

#### Scenario: Aviso do SmartScreen
- **WHEN** o Windows mostra o aviso
- **THEN** a pessoa encontra a explicação ao lado do download
