## Purpose
Contar uma aba inteira do stash a partir de uma única imagem pedida pela pessoa.

## ADDED Requirements

### Requirement: Uma imagem por aperto
O app SHALL capturar no máximo uma imagem por aperto, só da janela do jogo e só com ela na frente. O app MUST NOT mover o mouse, clicar, trocar de aba nem enviar teclas ao jogo nesse atalho.

#### Scenario: Outra janela na frente
- **WHEN** a pessoa aperta o atalho fora do jogo
- **THEN** nada é capturado e o app explica

#### Scenario: Tecla segurada
- **WHEN** a pessoa segura o atalho
- **THEN** só uma imagem é feita

### Requirement: Conferir antes de salvar
O app SHALL mostrar itens e quantidades ao lado da imagem, marcar os incertos e só SHALL atualizar o stash depois da confirmação.

#### Scenario: Número duvidoso
- **WHEN** uma quantidade não foi lida com segurança
- **THEN** ela aparece marcada para a pessoa corrigir

#### Scenario: Aba relida
- **WHEN** a pessoa confirma a mesma aba de novo
- **THEN** as quantidades daquela aba são trocadas, não somadas

#### Scenario: Item que sumiu
- **WHEN** um item contado antes não está na leitura nova
- **THEN** o app mostra a remoção antes de salvar

### Requirement: Destino da imagem
O app SHALL dizer antes do primeiro uso se a imagem fica no computador ou vai para o agente de IA da pessoa, e SHALL apagá-la depois da conferência.

#### Scenario: Leitura pelo agente
- **WHEN** a leitura usa o agente
- **THEN** a pessoa é avisada de que a imagem vai pela conta dela e pode cancelar

### Requirement: Aba não reconhecida
O app SHALL dizer quando não reconhecer a aba, sem chutar itens.

#### Scenario: Tela do jogo sem stash
- **WHEN** a imagem não tem uma aba aberta
- **THEN** o app pede para abrir o stash e nada muda
