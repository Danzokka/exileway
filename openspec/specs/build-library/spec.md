# build-library Specification

## Purpose
Builds de outras pessoas guardados como referência, com origem, versão e diferenças, sem se misturar aos personagens.

## Requirements

### Requirement: Referência separada
Um build importado como referência SHALL guardar autor, link e data, e MUST NOT virar o personagem ativo.

#### Scenario: Arquivo do Mobalytics
- **WHEN** a pessoa escolhe um arquivo do planner baixado
- **THEN** o app mostra título e etapas e pede confirmação antes de copiar

#### Scenario: Link sem acesso
- **WHEN** o site não libera o acesso automático
- **THEN** o app abre a página no navegador e mostra o que baixar ou copiar

### Requirement: Diferença entre versões
Ao importar de novo um build já guardado, o app SHALL manter a versão anterior e mostrar o que mudou em passivas, gemas, suportes e itens.

#### Scenario: Guia atualizado
- **WHEN** a versão nova troca dois suportes
- **THEN** a pessoa vê os que saíram e os que entraram

#### Scenario: Mesmo conteúdo
- **WHEN** o arquivo é igual ao guardado
- **THEN** o app diz que nada mudou

### Requirement: Seguir um build
A pessoa SHALL poder escolher qual referência seguir, e Trilha e Árvore SHALL usar essa escolha.

#### Scenario: Build do Path of Building
- **WHEN** a referência não tem etapas
- **THEN** ela aparece como etapa única
