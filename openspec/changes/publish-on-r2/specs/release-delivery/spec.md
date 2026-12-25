## Purpose
Como uma versão chega a quem baixa o app e a quem já o tem instalado.

## ADDED Requirements

### Requirement: Download público
O instalador da versão mais nova SHALL estar num endereço fixo e público, sem login, mesmo com o código privado.

#### Scenario: Pessoa sem conta
- **WHEN** alguém abre o endereço de download sem estar logado em nada
- **THEN** recebe o instalador da versão mais nova

### Requirement: Atualização assinada
O app SHALL procurar versão nova no endereço do R2 e SHALL instalar somente arquivo assinado com a chave do projeto.

#### Scenario: Versão nova
- **WHEN** há versão mais nova publicada
- **THEN** o app mostra as notas e um botão, instala e reabre na versão nova

#### Scenario: Arquivo alterado
- **WHEN** o instalador publicado não confere com a assinatura
- **THEN** o app recusa a instalação e continua na versão atual

#### Scenario: Endereço fora do ar
- **WHEN** o endereço não responde
- **THEN** o app continua funcionando e tenta de novo depois

### Requirement: Publicação completa
A publicação SHALL trocar o `latest.json` somente depois de o instalador da versão estar disponível, e MUST NOT sobrescrever o instalador de uma versão já publicada.

#### Scenario: Envio interrompido
- **WHEN** o envio do instalador falha
- **THEN** o `latest.json` continua apontando para a versão anterior

### Requirement: Passagem dos apps instalados
A 0.2.2 SHALL ser publicada também no GitHub. O repositório MUST NOT ficar privado antes de uma atualização vinda só do R2 ser confirmada num Windows.

#### Scenario: App na 0.2.1
- **WHEN** a pessoa abre a 0.2.1 com o repositório ainda público
- **THEN** ela recebe a 0.2.2, que passa a procurar versões no R2
