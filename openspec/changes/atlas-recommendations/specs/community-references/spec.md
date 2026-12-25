## ADDED Requirements

### Requirement: Guias e vídeos por objetivo
O app SHALL listar guias e vídeos da comunidade para campanha, primeiros mapas, moeda, bosses e mecânicas, com título, autor, patch e data quando a fonte os mostra.

#### Scenario: Abrir pela Trilha
- **WHEN** a pessoa escolhe “O que a comunidade indica” na Trilha
- **THEN** a lista abre ao lado, e cada link abre no navegador

#### Scenario: Vídeo
- **WHEN** a referência é um vídeo
- **THEN** ela aparece marcada como vídeo e diz se só o título foi conferido

#### Scenario: Patch antigo
- **WHEN** a referência é de um patch anterior ao 1.0
- **THEN** ela aparece com a marca de patch antigo
