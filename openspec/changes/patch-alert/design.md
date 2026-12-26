## Context
O motor vem junto com o app; patch novo exige versão nova do app.

## Goals / Non-Goals
**Goals:** ler em um minuto o que importa.
**Non-Goals:** aplicar mudança sozinho.

## Decisions
- **Notas são dado não confiável**, sem poder de instrução.
- **Avisar também quando o motor do app estiver atrás do jogo.**

- **O app não baixa as notas.** A pessoa abre a página oficial pelo link, copia o texto e cola. Sem fonte liberada também não há como perceber sozinho um patch novo: não existe consulta periódica nem tipo novo em Avisos.
- **Código comum acha os nomes; o assistente só explica.** As notas são comparadas com os nomes do Path of Building (gemas, bases, únicos e passivas notáveis), e vale sempre o nome mais longo. O assistente recebe só os trechos que citam algo da pessoa. Citação que não está neles é recusada.
- **Os interruptores do que o assistente lê valem aqui**, com um novo para a lista de desejos.
- **O motor só diz a versão grande** (`GameVersions.lua`, hoje 1.0). Com notas de versão maior, ele está atrás. Com notas de um ajuste da mesma versão (1.0.1, 1.0.0b, hotfix) ou sem versão no texto, não dá para saber, e o app também não dá número.
- **Guia é proposta de seguir outro build guardado; desejo, de tirar da lista; build, o cartão de mudança que já existe.** Nada acontece sem Aprovar.

### Fonte das notas, lida em 25/12/2026
| Fonte | O que as regras dizem | Uso automático |
|---|---|---|
| [Fórum e notícias do pathofexile.com](https://www.pathofexile.com/forum) | Os [termos](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy), item 7, proíbem programas automáticos e ferramentas de extração de dados no site. O [robots.txt](https://www.pathofexile.com/robots.txt) não bloqueia os tópicos, mas não muda os termos. | Não |
| [API da GGG](https://www.pathofexile.com/developer/docs) | Só cobre o que está na referência, que não tem notícias nem notas. | Não existe |
| [Steam Web API, ISteamNews](https://partner.steamgames.com/doc/webapi/ISteamNews) | A [página da API](https://steamcommunity.com/dev) pede chave para todo uso. Pelos [termos](https://steamcommunity.com/dev/apiterms) ela é pessoal e secreta, e um app público de código aberto não pode levá-la. O [robots.txt](https://api.steampowered.com/robots.txt) bloqueia tudo. | Não |
| [RSS da Steam](https://partner.steamgames.com/doc/marketing/event_tools) | É oferecido ao desenvolvedor do jogo, para o site dele. O [acordo de assinante](https://store.steampowered.com/subscriber_agreement/), item 4.C, proíbe automação no acesso ao conteúdo. | Não está claro, então não |

A página que o app abre, a pedido da pessoa e no navegador dela, é a de [notícias do jogo na Steam](https://store.steampowered.com/news/app/2694490). Uma permissão por escrito da GGG ou da Valve reabre a decisão.

## Risks / Trade-offs
- Mudança geral, sem o nome do que a pessoa usa ("Lightning Damage"), não aparece → a tela diz isso e traz o link das notas.
- Um texto escrito para enganar o assistente ainda chega a uma conversa comum, que tem a web e lê o stash e o histórico: por um build importado (título, autor e etapas), pelo texto de um item, ou pelas notas quando a pergunta não vem de Analisar. → As ferramentas marcam esses textos como dado e nada muda sem Aprovar, mas o assistente enganado poderia abrir um endereço com esses dados. Quem não quer o risco desliga cada dado em Configurações. O mesmo vale para quem usa o `exway mcp` em outro agente.
- A análise erra → trecho original sempre ao lado.

## Open Questions
- Pedir à GGG permissão para ler as notas, o que permitiria o aviso automático.
