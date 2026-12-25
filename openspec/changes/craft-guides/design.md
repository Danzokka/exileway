## Context
O assistente já usa o agente da pessoa. A decisão de baixar o vídeo do link foi tomada com conhecimento dos termos do site.

## Goals / Non-Goals
**Goals:** seguir um craft sem pausar vídeo.
**Non-Goals:** publicar guias de terceiros; aplicar moeda.

## Decisions
- **Legenda primeiro, imagens só nos momentos importantes**, para gastar menos.
- **O texto do vídeo é dado não confiável:** não vira instrução para o agente.
- **O programa de download é baixado à parte, se a pessoa usar links**; arquivo local funciona sem ele.

- **Base pública separada dos guias do jogador.** `ui/crafts.json` vai com o app e guarda só fatos, com as nossas palavras e o crédito de cada autor: nenhuma transcrição. O guia feito a partir de um vídeo que o jogador escolheu fica só no computador dele.
- **Formato de `ui/crafts.json`:**
  - `sources`: site, autor, link, data, patch e como a fonte foi conferida (`read`, `captions` ou `frames`, que é legenda mais imagens);
  - `rules`: regras que valem para vários crafts;
  - `names`: cada base e moeda usada, com `both`, `pob`, `prices` ou `unrecognized`. `pob` quer dizer que o nome existe no Path of Building, mas não tem preço na nossa tabela: o app não deve inventar um;
  - `crafts`: objetivo, espaços (com o que muda em cada um), base, faixa de gasto (ou `unknown`, se nenhum autor diz), materiais com quantidade por tentativa, passos, onde parar, riscos e confiança;
  - cada passo tem moedas, o que esperar, o que fazer se falhar, o risco de perder um mod e a fonte, com o minuto quando é vídeo;
  - `confidence.level` sai do número de autores independentes: 1 é `low`, 2 é `medium`, 3 ou mais é `high`. `differ` diz onde discordam;
  - `profit`, quando existe, guarda só o que o autor afirmou, com o minuto, e o que faz o lucro falhar. O app não calcula retorno a partir disso: o preço dos materiais vem na hora, e o preço de venda é digitado pelo jogador.

## Risks / Trade-offs
- Nome errado na legenda vira moeda errada no guia → conferir cada nome com o Path of Building e a tabela de preços e marcar o que não existe, sem corrigir em silêncio.
- O site bloqueia o download → oferecer o arquivo local.
- Guia errado custa caro → riscos no topo e aprovação obrigatória.

## O que a legenda resolve
Medido na pesquisa da base pública: 74 vídeos lidos pela legenda e imagens abertas em 3.

- **Resolve:** a ordem dos passos, o minuto, o motivo de cada escolha e o gasto que o autor diz ter tido, quando ele explica enquanto faz.
- **Resolve com a lista de nomes:** nomes próprios saem errados quase sempre ("aberration" por Abrasion, "Kamaki" por Komaki, "Hyde" por Hide). A comparação com os nomes conhecidos e com o efeito descrito acerta a maioria.
- **Não resolve em legenda traduzida:** essences, omens e marcas trocam de nome. Em dois vídeos em russo, a imagem mostrou Perfect Essence of Abrasion onde a legenda dizia "Destruction" e identificou a marca Crimson Leather.
- **Não resolve em gravação ao vivo sem explicação:** os passos ficam só na tela. No terceiro vídeo, nem as imagens de um trecho bastaram, e ele ficou fora da base.
- **Conclusão:** legenda primeiro. Abrir imagens quando a legenda é traduzida, quando um nome não é reconhecido ou quando o passo não é falado.

## Open Questions
- O protótipo de três guias feitos dos dois jeitos pelo agente do jogador (tarefa 1.1) ainda não foi rodado. A leitura acima foi feita à mão.
