## Context
A janela do overlay existe e não tira o foco do jogo. Trocar de personagem reinicia a medição no motor.

## Goals / Non-Goals
**Goals:** usar melhor uma leitura que já foi feita.
**Non-Goals:** segunda ação no jogo por tecla; substituir o overlay que a pessoa já usa.

## Decisions
- **O motor dos outros personagens fica separado** do principal e só abre quando a pessoa liga a opção.
- **A pergunta não é enviada sozinha**, porque usa a conta da pessoa.
- **Escolher um personagem liga a opção.** São até três, em Configurações; sem nenhum, o segundo motor nunca abre.
- **O motor dos outros fecha depois de 2 minutos sem medir**, ou na hora em que a pessoa tira o último personagem.
- **O build dos outros é lido onde está salvo**, sem cópia: a cópia teria a data de hoje e o app avisaria de um save novo que não existe.
- **Perguntar não simula tecla para trazer a janela.** Se o Windows recusar o foco, o item já está no campo e o botão da barra de tarefas pisca.

## Medido
Só o segundo motor, no Linux e sem o jogo, com o personagem de demonstração e o monge dos testes:
- Abrir leva cerca de 3 s. Cada personagem leva de 0,25 a 0,55 s.
- Memória: cerca de 350 MB depois dos dois primeiros personagens, 620 a 640 MB depois de 20 trocas, 660 a 730 MB depois de 40 e de 1 a 1,5 GB depois de 120. O Path of Building retém parte de cada troca, então o app reabre o motor a cada 8 leituras (24 trocas com três personagens); a leitura seguinte espera os 3 s da abertura.

Falta repetir com o jogo aberto (tarefa 1.3).

## Risks / Trade-offs
- Mais um motor gasta memória com o jogo aberto → desligado por padrão e fechado quando parado.
