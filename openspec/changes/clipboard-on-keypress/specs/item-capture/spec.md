## Purpose
Copiar e ler um item do jogo só quando a pessoa pede, sem deixar rastro na área de transferência dela.

## ADDED Requirements

### Requirement: Uma leitura por tecla
O app SHALL ler o item da área de transferência no máximo uma vez a cada vez que a pessoa aperta o atalho ou cola num campo. O app MUST NOT ler a área de transferência por temporizador, foco da janela ou mudança de conteúdo.

#### Scenario: Item copiado
- **WHEN** a pessoa passa o mouse num item do jogo e aperta o atalho
- **THEN** o app copia uma vez, lê uma vez, inclui o item em Comparar itens e mostra o resultado sobre o jogo

#### Scenario: Tecla segurada
- **WHEN** a pessoa mantém o atalho apertado
- **THEN** o app faz uma única cópia e uma única leitura

#### Scenario: Copiar sem apertar o atalho
- **WHEN** a pessoa copia um item e não aperta o atalho
- **THEN** o app não lê a área de transferência

### Requirement: Área de transferência devolvida
Quando o app copia o item, ele SHALL devolver o texto, a imagem ou os arquivos que a pessoa tinha copiado antes e SHALL pedir ao Windows para tirar o item do histórico (Win+V). O conteúdo guardado MUST NOT ser gravado nem enviado à tela.

#### Scenario: Texto copiado antes do atalho
- **WHEN** a pessoa tem um texto copiado e mede um item
- **THEN** Ctrl+V continua colando aquele texto

#### Scenario: Histórico ligado
- **WHEN** o histórico do Windows está ligado e o item entrou nele
- **THEN** o app apaga só a entrada daquele item

### Requirement: Só texto de item
O app SHALL descartar no Rust o texto que não for de item, sem enviá-lo à tela nem registrá-lo.

#### Scenario: Outro texto copiado
- **WHEN** a área de transferência tem um texto que não é item e a pessoa aperta o atalho
- **THEN** o app avisa que não achou um item, sem mostrar o texto

### Requirement: Atalho configurável
A pessoa SHALL poder trocar ou desligar o atalho, e a escolha SHALL valer ao reabrir o app. O padrão MUST NOT ser Alt+E.

#### Scenario: Atalho em uso
- **WHEN** outro programa já registrou a combinação
- **THEN** o app diz que o atalho está em uso e oferece escolher outro

#### Scenario: Desligado
- **WHEN** a pessoa desliga o atalho
- **THEN** a combinação volta a ficar livre para os outros programas

#### Scenario: Vários itens seguidos
- **WHEN** a pessoa solta o atalho e o aperta de novo sobre outro item
- **THEN** o app mede o novo item

#### Scenario: Atalho que não copiou
- **WHEN** o jogo não copia o item
- **THEN** o app registra o motivo e o tempo da tentativa, sem o conteúdo do item

#### Scenario: Cartão com a troca
- **WHEN** a medição termina
- **THEN** o cartão mostra o item no lugar do que está equipado, a mudança de DPS e só os atributos que mudam
- **AND** a arte que ainda não foi baixada entra depois, sem atrasar os números

#### Scenario: Espaço que o personagem não tem
- **WHEN** o item é um anel e o personagem só tem dois espaços de anel
- **THEN** o app compara com os anéis equipados

#### Scenario: Área de transferência ocupada
- **WHEN** outro programa está com a área de transferência aberta
- **THEN** o app espera um instante e, se não conseguir, diz que ela está ocupada

### Requirement: Cartão sai do caminho
O cartão SHALL fechar quando a pessoa clica fora dele, aperta Esc ou troca de janela. O clique e a tecla SHALL chegar ao jogo normalmente.

#### Scenario: Clique fora
- **WHEN** o cartão está aberto e a pessoa clica no jogo
- **THEN** o cartão fecha

#### Scenario: Clique no cartão
- **WHEN** a pessoa clica dentro do cartão
- **THEN** ele continua aberto e o jogo mantém o foco
