## ADDED Requirements

### Requirement: Alto contraste
A pessoa SHALL poder ligar o alto contraste, e o app SHALL seguir a preferência do Windows.

#### Scenario: Árvore
- **WHEN** o alto contraste está ligado
- **THEN** o caminho a seguir se distingue por forma e espessura, além da cor

### Requirement: Texto ajustável
A pessoa SHALL poder aumentar o texto até 150% e escolher uma fonte de leitura mais fácil, sem cortar conteúdo.

#### Scenario: 150% em janela de 900 px
- **WHEN** a pessoa usa o maior tamanho
- **THEN** nada fica cortado nem sobreposto

### Requirement: Árvore sem mouse
Toda passiva SHALL ser alcançável por teclado, com nome e efeito lidos por leitor de tela.

#### Scenario: Buscar e ir
- **WHEN** a pessoa busca uma passiva e aperta Enter
- **THEN** o foco vai até ela
