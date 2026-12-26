## Context
O instalador é NSIS padrão. A tela de boas-vindas pede um link ou um build salvo.

## Goals / Non-Goals
**Goals:** cinco minutos até o primeiro resultado.
**Non-Goals:** loja da Microsoft agora.

## Decisions
- **Manter o NSIS por baixo**, com janela própria por cima, para não mexer na atualização.
- **Modelos de issue e guia de contribuição** só se houver um canal público, porque o código ficará privado.
- **O exemplo é um arquivo do app**, `crates/exileway-core/src/example.xml`, compilado no programa: um Monk de nível 40 escrito à mão para isso, sem origem em personagem de alguém. O `monk.xml` dos testes também foi escrito neste repositório, mas não tem itens, árvore nem suportes, e não haveria o que melhorar nele. Nada muda no instalador.
- **Uma pasta só para o exemplo**, `cache/example`: `Root::data()` diz onde fica o que é da pessoa (builds, histórico, desejos, livro-caixa, etiquetas, stash, escolhas) e, no exemplo, aponta para lá. Assim cada tela funciona sem um "se for o exemplo", e um arquivo da pessoa nem é aberto. Arquivo novo com dado da pessoa usa `data()`, nunca `as_path()`. A pasta é refeita a cada entrada, e fechar o app sai do exemplo.
- **Na interface, o mesmo corte**: o estado do exemplo fica no `sessionStorage`, e entrar ou sair recarrega a página. As preferências do app (idioma, contraste, atalhos) passam para a pessoa; build, guia e skill principal, não. A receita que o cartão segue é uma só e continua valendo.
- **O que sairia do exemplo é recusado com o motivo**: assistente, enviar ao Path of Building, ler o log do jogo e medir item pelo atalho. Importar um personagem no exemplo guarda nos dados da pessoa, sai do exemplo e já mede.
- **O exemplo é medido na hora**, como qualquer personagem (cerca de um minuto na máquina de desenvolvimento). Números prontos no instalador envelheceriam a cada versão do motor.
- **Guia em uma faixa acima da tela**, sem cobrir nada: o que segura o personagem, ligar uma mudança, o número que mudou, trazer o seu. O passo do resultado só aparece com uma medição; sem mudança pronta ou fora do exemplo, os passos que não valem saem. O alvo ganha contorno e o texto diz o nome dele.
- **O guia abre sozinho só para quem veio das boas-vindas e nunca teve um personagem medido.** Pular, concluir ou chegar ao resultado encerra de vez, e Configurações abre de novo.

## Risks / Trade-offs
- Janela própria quebra a instalação silenciosa → testar `/S` e `/R` a cada versão.

## Open Questions
- Custo e requisitos de um certificado de assinatura.
- Canal público para bugs e ideias.
