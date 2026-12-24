## ADDED Requirements

### Requirement: Uma leitura por tecla
O app SHALL ler a área de transferência no máximo uma vez a cada vez que a pessoa aperta o atalho ou cola num campo. O app MUST NOT ler a área de transferência por temporizador, foco da janela ou mudança de conteúdo.

#### Scenario: Item copiado
- **WHEN** a pessoa passa o mouse num item do jogo e aperta o atalho
- **THEN** o app copia uma vez, lê uma vez, inclui o item em Comparar itens e mostra o resultado sobre o jogo

#### Scenario: Tecla segurada
- **WHEN** a pessoa mantém o atalho apertado
- **THEN** o app faz uma única cópia e uma única leitura

#### Scenario: Copiar sem apertar o atalho
- **WHEN** a pessoa copia um item e não aperta o atalho
- **THEN** o app não lê a área de transferência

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

#### Scenario: Vários itens com a tecla segurada
- **WHEN** a pessoa mantém o Alt e aperta X em outro item
- **THEN** o app mede o novo item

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
