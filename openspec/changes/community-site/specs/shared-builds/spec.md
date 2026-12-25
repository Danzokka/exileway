## Purpose
Builds que a pessoa publica do app e que qualquer um abre no navegador.

## ADDED Requirements

### Requirement: Publicar sem dados da conta
O app SHALL mostrar exatamente o que será publicado, e MUST NOT incluir nome de personagem, conta, stash ou conversas.

#### Scenario: Publicar
- **WHEN** a pessoa confirma
- **THEN** recebe um link que abre sem login

### Requirement: Apagar
A pessoa SHALL poder apagar o que publicou, sem criar conta.

#### Scenario: Link apagado
- **WHEN** a pessoa apaga
- **THEN** o link deixa de funcionar e o conteúdo sai do servidor

### Requirement: Denúncia
Toda página publicada SHALL ter um jeito de denunciar.

#### Scenario: Conteúdo impróprio
- **WHEN** alguém denuncia
- **THEN** a pessoa responsável pode tirar a página do ar
