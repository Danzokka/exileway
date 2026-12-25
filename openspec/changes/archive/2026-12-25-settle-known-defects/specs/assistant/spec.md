## ADDED Requirements

### Requirement: Fila que não se perde
Depois de um erro ou de Parar, o app SHALL manter a pergunta da fila visível com as opções de enviar e descartar, e MUST NOT enviá-la sozinho. Desfazer a exclusão de uma conversa SHALL restaurar a fila dela.

#### Scenario: Erro com fila
- **WHEN** a resposta falha e há uma pergunta na fila
- **THEN** a pergunta continua visível, com Enviar e Descartar

#### Scenario: Outra conversa termina
- **WHEN** uma conversa tem pergunta esperando depois de um erro e outra conversa termina de responder
- **THEN** a pergunta que espera não é enviada

#### Scenario: Desfazer exclusão
- **WHEN** a pessoa apaga uma conversa com pergunta na fila e desfaz
- **THEN** a conversa volta com a pergunta
