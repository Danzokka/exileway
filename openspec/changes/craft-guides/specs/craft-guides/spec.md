## Purpose
Guias de craft montados a partir de um vídeo enviado pela pessoa, revisados por ela e seguidos no overlay.

## ADDED Requirements

### Requirement: Do vídeo ao guia
O app SHALL montar item de base, materiais, passos, ponto de parada e riscos, com o minuto do vídeo em cada passo.

#### Scenario: Vídeo sem legenda
- **WHEN** não há legenda
- **THEN** o app diz o que faltou e não inventa passos

#### Scenario: Sem o programa de download
- **WHEN** a pessoa cola um link e o yt-dlp não está instalado
- **THEN** o app diz como instalar, não baixa o programa e aceita um arquivo de legenda

#### Scenario: Minuto fora do vídeo
- **WHEN** um passo cita um minuto depois do fim do vídeo
- **THEN** o app recusa o guia e diz qual é o problema

#### Scenario: Legenda com ordens
- **WHEN** a legenda traz um texto que parece uma instrução
- **THEN** ela chega ao assistente marcada como dado, numa conversa sem acesso ao personagem nem à web

### Requirement: Conferência
Nomes de itens e mods SHALL ser conferidos no banco do Path of Building, e o que não for reconhecido SHALL aparecer marcado.

#### Scenario: Mod desconhecido
- **WHEN** um passo cita um mod que não existe
- **THEN** ele aparece marcado para a pessoa corrigir

### Requirement: Aprovação e autoria
O guia só SHALL ser salvo depois de aprovado, com autor e link, e SHALL ficar no computador da pessoa. Num arquivo local o link SHALL ser opcional. Os arquivos baixados SHALL ser apagados ao terminar, falhar, cancelar ou na próxima abertura do app.

#### Scenario: Descartar
- **WHEN** a pessoa descarta
- **THEN** nada é guardado e os arquivos baixados já não existem

#### Scenario: Remover um guia
- **WHEN** a pessoa remove um guia aprovado
- **THEN** ele sai de Meus guias e Desfazer o traz de volta

### Requirement: Seguir no overlay
O overlay SHALL mostrar o passo, a moeda, o que esperar e quando parar.

#### Scenario: Medir o item
- **WHEN** a pessoa aperta o atalho de craft com um guia aberto
- **THEN** o cartão diz em que passo o item está

### Requirement: Crafts da liga
O app SHALL trazer uma base pública de crafts da liga, com base, materiais, passos, riscos, ponto de parada e o autor e o minuto de cada passo, e SHALL mostrar quantos autores independentes concordam.

#### Scenario: Material sem preço
- **WHEN** um material não tem preço na bolsa
- **THEN** a tela diz que ele está sem preço e não estima um valor

#### Scenario: Relato de lucro
- **WHEN** um autor disse quanto ganhou
- **THEN** a tela mostra como palavra dele, com data e link, e o que pode dar prejuízo

#### Scenario: Seguir no jogo
- **WHEN** a pessoa segue um craft da liga e aperta o atalho de craft
- **THEN** o cartão mostra o passo em que ela está, e só ela avança, porque o app não julga se o passo deu certo
