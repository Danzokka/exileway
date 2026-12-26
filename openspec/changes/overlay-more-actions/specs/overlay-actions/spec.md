## Purpose
Ações do cartão que aparece sobre o jogo depois que a pessoa mede um item.

## ADDED Requirements

### Requirement: Outros personagens
A pessoa SHALL poder escolher até três outros personagens para medir o mesmo item, sem atrasar o resultado do ativo.

#### Scenario: Serve a outro
- **WHEN** o item não melhora o ativo e melhora outro
- **THEN** o cartão mostra o nome do outro e o ganho

#### Scenario: Medição longa
- **WHEN** os outros ainda estão sendo medidos
- **THEN** o resultado do ativo já está no cartão

### Requirement: Perguntar sobre o item
Um botão do cartão SHALL abrir o assistente com o item anexado, sem copiar de novo e sem enviar a pergunta sozinho.

#### Scenario: Perguntar
- **WHEN** a pessoa usa o botão
- **THEN** o app abre com o item no campo de pergunta, à espera dela

### Requirement: Lugar certo na tela
O cartão SHALL aparecer inteiro no monitor do jogo, com qualquer escala do Windows.

#### Scenario: Dois monitores
- **WHEN** o jogo está no segundo monitor, com escala de 150%
- **THEN** o cartão aparece nele, sem corte
