## Purpose
Caminho entre baixar o app e ver o primeiro número do próprio personagem.

## ADDED Requirements

### Requirement: Instalador próprio
O instalador SHALL ter a identidade do ExileWay, mostrar o andamento e manter a instalação silenciosa usada pela atualização.

#### Scenario: Atualização
- **WHEN** o app se atualiza
- **THEN** nenhuma janela do instalador aparece

#### Scenario: Falha
- **WHEN** a instalação falha
- **THEN** a versão anterior continua funcionando

### Requirement: Primeiro resultado
A primeira abertura SHALL levar a pessoa a trazer um personagem e ver uma melhoria medida, e SHALL oferecer um personagem de exemplo, marcado como exemplo.

#### Scenario: Sem Path of Building
- **WHEN** a pessoa não tem o Path of Building
- **THEN** ela pode colar um link ou usar o exemplo

#### Scenario: Exemplo separado
- **WHEN** a pessoa usa o app com o personagem de exemplo
- **THEN** todas as telas dizem que é um exemplo, um clique traz o personagem dela, e nada entra nos builds, histórico, desejos, livro-caixa ou etiquetas dela

### Requirement: Guia da primeira abertura
O app SHALL oferecer um guia de até quatro passos sobre as telas, que termina em um número medido, sem bloquear o app, pelo teclado e com leitor de tela.

#### Scenario: Guia encerrado
- **WHEN** a pessoa pula ou conclui o guia
- **THEN** ele não volta sozinho, e Configurações pode abri-lo de novo

#### Scenario: Quem já usa o app
- **WHEN** o app abre com um personagem já medido
- **THEN** nem o guia nem o exemplo aparecem

#### Scenario: Passo que não vale
- **WHEN** o personagem não tem uma mudança pronta para ligar
- **THEN** o guia não mostra os passos que dependem dela

### Requirement: Confiança
A página de download SHALL explicar o aviso do Windows enquanto o instalador não for assinado.

#### Scenario: Aviso do SmartScreen
- **WHEN** o Windows mostra o aviso
- **THEN** a pessoa encontra a explicação ao lado do download
