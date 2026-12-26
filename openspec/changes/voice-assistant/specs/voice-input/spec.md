## Purpose
Perguntar ao assistente por voz, com o microfone aberto só enquanto a pessoa segura o atalho.

## ADDED Requirements

### Requirement: Segurar para falar
O microfone SHALL ficar aberto só com o atalho apertado, com indicação na tela.

#### Scenario: Soltar
- **WHEN** a pessoa solta o atalho
- **THEN** o microfone fecha na hora

### Requirement: Conferir o texto
O texto reconhecido SHALL aparecer antes do envio, e a pessoa SHALL poder corrigir ou cancelar.

#### Scenario: Nome do jogo
- **WHEN** a pessoa fala o nome de uma skill em inglês no meio de uma frase em português
- **THEN** o texto traz o nome certo ou o marca como incerto

### Requirement: Destino do áudio
O app SHALL dizer se o áudio fica no computador ou é enviado, e MUST NOT guardá-lo.

#### Scenario: Primeiro uso
- **WHEN** a pessoa liga a função
- **THEN** vê o destino do áudio e o tamanho do que será baixado
