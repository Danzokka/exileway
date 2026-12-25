## Purpose
Guias de craft montados a partir de um vídeo enviado pela pessoa, revisados por ela e seguidos no overlay.

## ADDED Requirements

### Requirement: Do vídeo ao guia
O app SHALL montar item de base, materiais, passos, ponto de parada e riscos, com o minuto do vídeo em cada passo.

#### Scenario: Vídeo sem legenda
- **WHEN** não há legenda nem áudio transcrito
- **THEN** o app diz o que faltou e não inventa passos

### Requirement: Conferência
Nomes de itens e mods SHALL ser conferidos no banco do Path of Building, e o que não for reconhecido SHALL aparecer marcado.

#### Scenario: Mod desconhecido
- **WHEN** um passo cita um mod que não existe
- **THEN** ele aparece marcado para a pessoa corrigir

### Requirement: Aprovação e autoria
O guia só SHALL ser salvo depois de aprovado, com autor e link, e SHALL ficar no computador da pessoa. O vídeo baixado SHALL ser apagado ao terminar.

#### Scenario: Descartar
- **WHEN** a pessoa descarta
- **THEN** guia e vídeo são apagados

### Requirement: Seguir no overlay
O overlay SHALL mostrar o passo, a moeda, o que esperar e quando parar.

#### Scenario: Medir o item
- **WHEN** a pessoa aperta o atalho de craft com um guia aberto
- **THEN** o cartão diz em que passo o item está
