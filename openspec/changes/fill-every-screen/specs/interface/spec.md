## ADDED Requirements

### Requirement: Altura inteira
Em 1920×1040, nenhuma tela SHALL ter mais de um quarto da altura útil vazio embaixo quando houver conteúdo relacionado para mostrar. O app MUST NOT esticar texto nem repetir números só para preencher.

#### Scenario: Tela com pouco conteúdo
- **WHEN** a pessoa maximiza o app em E se ou Configurações
- **THEN** o espaço é usado por conteúdo útil ou a composição fica equilibrada

### Requirement: Regras conferidas
O CI SHALL recusar controle nativo aparente, `title`, `alert`, `confirm` e `prompt` na interface.

#### Scenario: Controle nativo novo
- **WHEN** uma mudança inclui um `select` nativo
- **THEN** o CI falha e aponta o arquivo
