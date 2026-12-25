## Purpose
Leitura das notas de patch pelo olhar do personagem e dos planos da pessoa.

## ADDED Requirements

### Requirement: Aviso sem gasto
O app SHALL avisar de patch novo e MUST NOT iniciar a análise sem a pessoa pedir.

#### Scenario: Patch novo
- **WHEN** sai um patch
- **THEN** a pessoa vê o aviso com Analisar e Ler as notas

### Requirement: Trecho original
Cada ponto do resultado SHALL trazer o trecho das notas e o link.

#### Scenario: Sem relação
- **WHEN** o patch não toca em nada da pessoa
- **THEN** o resultado diz isso

### Requirement: Aprovar
Mudança em build, desejo ou guia SHALL aparecer como antes e depois, com Aprovar e Descartar.

#### Scenario: Descartar
- **WHEN** a pessoa descarta
- **THEN** nada muda

### Requirement: Número só com motor atualizado
O app MUST NOT dar o efeito em DPS enquanto o Path of Building não tiver o patch.

#### Scenario: Motor antigo
- **WHEN** a pessoa analisa no dia do patch
- **THEN** o app diz que ainda não dá para medir
