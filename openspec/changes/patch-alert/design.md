## Context
O motor vem junto com o app; patch novo exige versão nova do app.

## Goals / Non-Goals
**Goals:** ler em um minuto o que importa.
**Non-Goals:** aplicar mudança sozinho.

## Decisions
- **Notas são dado não confiável**, sem poder de instrução.
- **Avisar também quando o motor do app estiver atrás do jogo.**

- **O app baixa as notas uma vez por dia (decisão do usuário, 26/12/2026).** Antes a pessoa colava, porque nenhuma fonte libera a leitura automática. O usuário decidiu, sabendo do risco abaixo, ler os dados públicos da página de notas do pathofexile2.com. Colar continua, dobrado em Trazer outra nota.
- **Um pedido só.** A lista (`/internal-api/community/posts`, 40 por vez) traz o texto inteiro: em 26/12/2026 vieram 26 notas, da 1.0.0 à 1.0.1 Hotfix 5, em 651 KB. Por isso o app não busca nota por nota; uma que venha sem texto é tratada como mudança da fonte.
- **O Rust decide a hora.** A tela pergunta ao abrir e a cada dez minutos, e quase sempre a resposta é "ainda não". A tentativa é gravada antes do pedido, então uma falha não vira repetição: recusa ou formato desconhecido esperam um dia, falta de resposta espera uma hora.
- **O que veio fica em `cache/patch-notes.json`** (texto puro, até 100 notas); as notas coladas continuam em `patch-notes.json`, no formato de antes. Os pontos nunca são guardados: são refeitos a cada abertura da tela.
- **Texto de fora:** resposta de até 8 MB, só https, título cortado em 120 letras, link montado com o número da nota, tudo escapado na tela.
- **O assistente recebe o identificador do patch**, então a conversa continua no patch em que começou.
- **Código comum acha os nomes; o assistente só explica.** As notas são comparadas com os nomes do Path of Building (gemas, bases, únicos e passivas notáveis), e vale sempre o nome mais longo. O assistente recebe só os trechos que citam algo da pessoa. Citação que não está neles é recusada.
- **Os interruptores do que o assistente lê valem aqui**, com um novo para a lista de desejos.
- **O motor só diz a versão grande** (`GameVersions.lua`, hoje 1.0). Com notas de versão maior, ele está atrás. Com notas de um ajuste da mesma versão (1.0.1, 1.0.0b, hotfix) ou sem versão no texto, não dá para saber, e o app também não dá número.
- **Guia é proposta de seguir outro build guardado; desejo, de tirar da lista; build, o cartão de mudança que já existe.** Nada acontece sem Aprovar.

### Fonte das notas, lida em 25 e 26/12/2026
| Fonte | O que as regras dizem | Uso automático |
|---|---|---|
| [Página de notas do pathofexile2.com](https://pathofexile2.com/community/post/683), pelos dados que ela mesma lê | Contra a letra dos [termos](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy) da GGG, itens 7.3 e 7.6, e a documentação para desenvolvedores recusa acesso a APIs internas. | **Sim, por decisão do usuário em 26/12/2026**: uma vez por dia, sem login, cookie nem token, `User-Agent: ExileWay`, com interruptor em Configurações |
| [Fórum e notícias do pathofexile.com](https://www.pathofexile.com/forum) | Os [termos](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy), item 7, proíbem programas automáticos e ferramentas de extração de dados no site. O [robots.txt](https://www.pathofexile.com/robots.txt) não bloqueia os tópicos, mas não muda os termos. | Não |
| [API da GGG](https://www.pathofexile.com/developer/docs) | Só cobre o que está na referência, que não tem notícias nem notas. | Não existe |
| [Steam Web API, ISteamNews](https://partner.steamgames.com/doc/webapi/ISteamNews) | A [página da API](https://steamcommunity.com/dev) pede chave para todo uso. Pelos [termos](https://steamcommunity.com/dev/apiterms) ela é pessoal e secreta, e um app público de código aberto não pode levá-la. O [robots.txt](https://api.steampowered.com/robots.txt) bloqueia tudo. | Não |
| [RSS da Steam](https://partner.steamgames.com/doc/marketing/event_tools) | É oferecido ao desenvolvedor do jogo, para o site dele. O [acordo de assinante](https://store.steampowered.com/subscriber_agreement/), item 4.C, proíbe automação no acesso ao conteúdo. | Não está claro, então não |

A página que o app abre, a pedido da pessoa e no navegador dela, é a de [notícias do jogo na Steam](https://store.steampowered.com/news/app/2694490). Se a GGG pedir para parar, a busca sai do app e colar continua valendo.

## Risks / Trade-offs
- A leitura automática vai contra os termos da GGG, que pode bloquear o app, pedir para tirar a função ou agir contra quem a usa. → Um pedido por dia, sem conta ligada a ele, interruptor, e parada em 403, 429 ou resposta estranha. O risco foi aceito pelo usuário e está dito em Configurações.
- A API é interna e muda sem aviso. → A tela diz que a fonte mudou, mostra o que já veio e oferece colar.
- Mudança geral, sem o nome do que a pessoa usa ("Lightning Damage"), não aparece → a tela diz isso e traz o link das notas.
- Um texto escrito para enganar o assistente ainda chega a uma conversa comum, que tem a web e lê o stash e o histórico: por um build importado (título, autor e etapas), pelo texto de um item, ou pelas notas quando a pergunta não vem de Analisar. → As ferramentas marcam esses textos como dado e nada muda sem Aprovar, mas o assistente enganado poderia abrir um endereço com esses dados. Quem não quer o risco desliga cada dado em Configurações. O mesmo vale para quem usa o `exway mcp` em outro agente.
- A análise erra → trecho original sempre ao lado.

## Open Questions
- Pedir à GGG permissão por escrito para esta leitura.
