# character-source Specification

## Purpose
De onde vem o personagem que o app mede, como trocá-lo e como ele acompanha o save do Path of Building.

## Requirements
### Requirement: Importar por link ou código
O app SHALL aceitar o código do Path of Building ou um link dos sites que o publicam, e SHALL recusar com uma explicação o que não for um build de Path of Exile 2. O nome do arquivo gravado MUST NOT vir direto do texto importado.

#### Scenario: Código válido
- **WHEN** a pessoa cola um código do Path of Building
- **THEN** o personagem é salvo, medido e passa a ser o ativo

#### Scenario: Link sem código
- **WHEN** o link não traz um build
- **THEN** o app explica o que copiar e não muda o personagem ativo

### Requirement: Trocar de personagem
O app SHALL listar os builds salvos com classe, nível e data, e SHALL reaproveitar a medição guardada quando o save não mudou.

#### Scenario: Já medido
- **WHEN** a pessoa volta a um personagem que não mudou
- **THEN** os números aparecem sem medir de novo

#### Scenario: Nunca medido
- **WHEN** a pessoa escolhe um personagem sem medição
- **THEN** o app mede e mostra o andamento

### Requirement: Acompanhar o save
Com a janela visível, o app SHALL medir de novo quando o build ativo for salvo no Path of Building, e SHALL oferecer a troca quando outro build for salvo.

#### Scenario: Save do build ativo
- **WHEN** a pessoa salva o build ativo no Path of Building
- **THEN** o app mede sem precisar de clique

#### Scenario: Save sem mudança
- **WHEN** a pessoa pede para atualizar e o arquivo é o mesmo
- **THEN** o app diz o nível e a data do save e mostra como trazer o personagem de hoje

### Requirement: Levar ao Path of Building
O app SHALL copiar o código do personagem e SHALL gravar uma cópia na pasta do Path of Building sem substituir outro build.

#### Scenario: Nome já usado
- **WHEN** já existe um build com o mesmo nome
- **THEN** a cópia recebe outro nome e o existente fica intacto
