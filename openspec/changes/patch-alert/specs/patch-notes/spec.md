## Purpose
Leitura das notas de patch pelo olhar do personagem e dos planos da pessoa.

## ADDED Requirements

### Requirement: Aviso sem gasto
O app SHALL mostrar o que as notas trazidas pela pessoa tocam e MUST NOT iniciar a análise sem ela pedir. O app MUST NOT baixar notas de um site cujas regras não liberem a leitura automática.

#### Scenario: Patch novo
- **WHEN** a pessoa cola as notas de um patch que cita algo dela
- **THEN** ela vê os pontos com Analisar e Ler as notas, e nada foi gasto da conta dela

#### Scenario: Conta avisada
- **WHEN** a pessoa vai analisar
- **THEN** a tela diz antes do clique que a análise usa a conta dela

### Requirement: Trecho original
Cada ponto do resultado SHALL trazer o trecho das notas e o link.

#### Scenario: Citação inventada
- **WHEN** o assistente cita um trecho ou nome que não está nas notas
- **THEN** o cartão é recusado

#### Scenario: Texto com ordens
- **WHEN** as notas trazem uma instrução
- **THEN** ela é tratada como dado, e nada acontece sem a pessoa aprovar

#### Scenario: Conversa sem a web
- **WHEN** a pessoa pede a análise das notas, ou continua a conversa dela
- **THEN** o assistente tem as ferramentas do app e não abre páginas, para um texto de fora não levar os dados da pessoa a um site

#### Scenario: Leitura desligada
- **WHEN** a pessoa desligou os builds guardados ou os desejos para o assistente
- **THEN** a análise não os recebe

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

#### Scenario: Versão incerta
- **WHEN** as notas são de um ajuste da versão que o motor tem, ou não dizem a versão
- **THEN** o app diz que não sabe se o motor já inclui o patch e não dá número
