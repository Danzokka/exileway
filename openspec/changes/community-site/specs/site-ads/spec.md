## Purpose
Anúncios que pagam os custos do projeto, só no site e com consentimento.

## ADDED Requirements

### Requirement: Só no site
O app MUST NOT mostrar anúncios nem carregar página com anúncios.

#### Scenario: Abrir o site pelo app
- **WHEN** a pessoa clica num link do site
- **THEN** ele abre no navegador

### Requirement: Consentimento
O site SHALL pedir consentimento onde a lei exige e funcionar para quem recusa.

#### Scenario: Recusar
- **WHEN** a pessoa recusa
- **THEN** o conteúdo continua acessível
