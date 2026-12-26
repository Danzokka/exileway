# ExileWay

[English](README.md)

Laboratório de builds de Path of Exile 2 para Windows. Lê o personagem salvo no [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), roda o mesmo motor de cálculo e mostra o que mais melhora a sua build.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Instalar

1. Baixe o `exileway-setup.exe` da [última release](https://github.com/Danzokka/exileway/releases/latest). O instalador não tem assinatura da Microsoft: no aviso do SmartScreen, clique em Mais informações e em Executar assim mesmo.
2. No Path of Building para PoE2, importe o seu personagem e salve o build.
3. Abra o ExileWay e escolha o build.

Instala em `%LOCALAPPDATA%\Programs\ExileWay`, sem administrador, e se atualiza sozinho.

## O que faz

- **Path of Leveling**: a trilha mede cada próximo passo em cima do anterior. Personagem, Equipamento, Gemas, Árvore e Atlas mostram o que você tem, com o tier de cada mod, e comparam com o guia que você segue, lido do arquivo do planner do jogo ou de um Path of Building. Builds guardados reúne as referências de outras pessoas e mostra o que mudou em cada versão nova, e simula a troca da sua árvore até a de um deles, etapa por etapa.
- **Histórico**: guarda no computador cada save que muda o personagem, mostra DPS, vida efetiva e nível ao longo do tempo e compara duas datas.
- **Sessão e Mapas**: mapas por hora, tempo por mapa, tempo no hideout, mortes e níveis de cada sessão, e os mapas que mais matam você. Usa o log do jogo, com a sua permissão.
- **Entender a morte**: cada morte chega sozinha pelo log do jogo, com o ponto mais fraco do seu personagem e o que mais o levanta. Complete com o dano do Death Recap para ver quanto cada defesa segurou e a menor mudança que deixaria você vivo.
- **Dano real**: escolha o alvo, a distância, o tempo batendo e o que você mantém ligado na luta, e veja a simulação ao longo do tempo com tudo o que ela supõe.
- **E se**: muda mod, item, gema, suporte ou nível e vê o resultado na hora.
- **Fila de upgrades e Comparar**: pesa cada mod possível de um espaço para o seu personagem, abre uma busca no trade com esses pesos e mede os itens que você copiar.
- **Mercado**: preço, gráfico de 7 dias e volume de moedas, runas, essências, omens e gemas brutas, com dados do poe.ninja. Tem conversor, favoritos, altas e quedas, aviso de pouca negociação e um histórico guardado no computador.
- **Avisos**: pedido de compra, troca aceita, preço alvo de um favorito, item vendido e versão nova, na ilha com o app na frente ou pelo Windows com ele atrás do jogo. Cada tipo liga e desliga sozinho, com o seu volume.
- **Stash**: soma as suas pilhas em divine. Entram à mão, uma por vez com Alt+X, ou uma aba inteira por imagem. A visão “Vender primeiro” ordena o que vale vender agora, com o motivo, e deixa de fora o que você guarda, quer ou usa no build seguido.
- **Etiquetas**: marque itens e pilhas com Guardar, Vender, Outro personagem ou uma etiqueta sua, com nota, e filtre Comparar e Stash por elas. Ficam guardadas só no computador.
- **Lista de desejos**: guarde o que quer comprar ou fazer, com motivo e preço. O ganho é medido de novo no personagem em uso, e o app avisa quando o stash paga. Fica guardada só no computador.
- **Vendas**: se você ligar, a tela se preenche com os seus anúncios do trade. O que sai da loja conta como vendido, com o preço e o intervalo de horas, e entra uma vez no Livro-caixa; se o mesmo item voltar, a venda é descartada. Tirou sem vender? Um clique corrige. Também dá para anotar à mão. Fica guardado só no computador.
- **Livro-caixa**: leia as abas quando começar e quando parar de jogar, e a tela Sessão mostra o que entrou, o que saiu e o saldo por hora em divine, com a mudança de preço à parte. Você diz se foi farm, venda, compra ou craft, vê os totais e exporta em CSV. Fica guardado só no computador.
- **Crafts**: a sequência de cada item que você craftou lendo com Alt+C antes e depois de cada moeda, com o que mudou, a diferença no personagem e o custo. Fica guardada só no computador.
- **Crafts da liga**: 34 crafts tirados de vídeos e guias da comunidade, por tipo de item, com base, materiais no preço de hoje, passos, riscos e o crédito de cada autor, no minuto do vídeo. O que cada um diz ter ganho aparece como relato, sem conta de lucro do app. O assistente também monta um guia a partir da legenda de um vídeo, que você revisa antes de guardar.
- **Áreas e notas**: as recompensas permanentes da campanha e as regras dos Trials, com as fontes, o que cada personagem já pegou e as suas notas e conjuntos de tablets, achados pelo nome. Um atalho, desligado até você escolher, mostra sobre o jogo o que importa na área atual, lida do log se você permitir.
- **Sobre o jogo**: Alt+X mede o item sob o mouse e Alt+C sugere até três rotas de craft, com o preço das moedas, compara com comprar pronto e acompanha a rota que você fixar. O cartão mede também em até três outros personagens e leva o item ao assistente. O jogo precisa estar em inglês.
- **Notas de patch**: uma vez por dia o app lê a página pública de notas do jogo, sem login, avisa quando sai um patch e mostra só o que cita o seu personagem, os builds guardados e os desejos, com o trecho original. A seu pedido, o assistente explica e propõe mudanças para você aprovar. Os termos da GGG não liberam essa leitura automática: dá para desligar em Configurações e colar as notas você mesmo.
- **Assistente**: responde sobre build, itens e mecânica fazendo as contas no Path of Building. Mudança que ele sugere só entra no E se quando você aprova.
- **Idioma e leitura**: português ou inglês, alto contraste, texto até 150% e uma fonte mais fácil de ler, no app e no cartão sobre o jogo.
- **Personagens**: troque entre os builds salvos no Path of Building ou importe um por link ou código.

### Log do jogo

Se você permitir, o app lê o `Client.txt` que o jogo grava para saber o nível do seu personagem e avisar quando o save do Path of Building ficou para trás. Ele guarda nível, morte, área (com o número que o jogo dá a cada mapa aberto), troca, a hora em que o jogo abriu e fechou e o sinal de que houve um pedido de compra, sem o texto nem o nome. É daí que vêm os avisos de compra, de troca e de morte. Com cada morte ele guarda também a medida do seu personagem e o golpe que você digitou. As conversas são descartadas e nada disso sai da sua máquina. Dá para desligar e apagar em Configurações. Por enquanto só reconhece o jogo em inglês.

### Junto com o jogo

No Windows, o app pode abrir com o sistema, ficar na bandeja e reagir quando o jogo abre. Vem desligado. Para saber se o jogo está aberto, ele procura só o nome na lista de programas, sem abrir o processo. Para sair da bandeja, clique com o botão direito no ícone e em Sair.

### Assistente

Usa o [Claude Code](https://code.claude.com/docs) ou o [Codex](https://developers.openai.com/codex) que você já tem instalado e logado. O app não pede chave de API. A pergunta e os dados do personagem vão para o agente que você escolher, pela sua conta. Ele só recebe as ferramentas do laboratório e a pesquisa na web: sem terminal e sem acesso aos seus arquivos. Quando você pergunta, ele também pode ler o stash contado, os builds guardados, o histórico do personagem e os desejos que as notas de patch citam; a resposta diz o que usou, e cada um desliga em Configurações, o que vale também para o MCP.

### Trade e regras da GGG

Para pesquisar e comprar, o app só monta links, e quem pesquisa e compra é você. Ele **não usa a API da conta** e só contata o site do trade se você ligar “Minha loja”, na tela Vendas: aí ele lê os anúncios da sua própria conta, pelo nome dela e sem login, senha ou cookie, ao abrir e a cada 15 minutos com o app aberto. A [documentação da GGG](https://www.pathofexile.com/developer/docs) não libera essa consulta para terceiros, e ela vai contra os termos de uso: o site pode bloquear a sua rede por um tempo, e a GGG pode agir contra a conta. Vem desligado, e uma chave em Configurações desliga de novo. Ele não lê a memória do jogo. Com o mouse sobre um item, o atalho (Alt+X, dá para trocar ou desligar) copia o item uma vez, lê a área de transferência uma vez e mostra o resultado sobre o jogo; só textos de item são usados. O atalho da aba do stash (Alt+S) vem desligado: ligado, ele tira uma imagem da janela do jogo a cada aperto, lê os itens na sua máquina e descarta a imagem depois que você confere.

## Terminal

O `exway.exe` fica na pasta do app.

    exway char                                  # personagem
    exway calc --mod "30% increased Attack Speed"
    exway upgrades Boots --goal defence --max "5 chaos"
    exway rate item1.txt item2.txt              # ou "-" para ler da entrada
    exway lookup execute --kind support
    exway ask "o que trava o meu dano?"
    exway public                                # o que uma página pública mostraria; nada é enviado
    exway builds | use NOME | plans | collect
    exway --help

### MCP

As mesmas ferramentas em qualquer agente:

    claude mcp add exileway -- "%LOCALAPPDATA%\Programs\ExileWay\exway.exe" mcp

## Desenvolver

Linux ou WSL, com Rust, gcc, make, `libwebkit2gtk-4.1-dev` e `libgtk-3-dev`.

    scripts/vendor.sh                             # Path of Building, LuaJIT e luautf8
    cargo run --release -p exileway-app
    cargo test --workspace                        # e -- --ignored para os que usam o motor
    node --test tests/ui/*.test.js                # interface, sem dependências

| Pasta | O quê |
|---|---|
| `engine/calc.lua` | conversa com o Path of Building sem interface |
| `crates/exileway-pob` | motor em LuaJIT, personagem, cenários e texto de item |
| `crates/exileway-trade` | buscas e links do trade, sem rede |
| `crates/exileway-vision` | itens e quantidades numa imagem do stash |
| `crates/exileway-core` | pastas, configurações, planner, coleta, conselhos e ferramentas |
| `crates/exileway-assistant` | agente de IA e servidor MCP |
| `crates/exileway-cli` | o `exway` |
| `app/src-tauri` | a janela, o atalho, a janela sobre o jogo e o atualizador |
| `delivery` | o Worker da Cloudflare que vai entregar o instalador, ainda não ligado, e o [passo a passo](delivery/RUNBOOK.md) |
| `ui` | as telas; `lang/` tem os textos em português e em inglês, `strings.js` dá nome aos códigos do Rust e `notes.json` guarda o que o Path of Building não calcula, com a condição, a fonte e a versão de cada nota |

Instalador: `scripts/package.sh`, com `cargo-xwin`, `mingw-w64`, `nsis` e `rsync`. Depois de um patch que mude a árvore: `python3 ui/tree_data.py && python3 ui/assets.py`.

### Publicar

Suba a versão em `Cargo.toml`, descreva em `CHANGELOG.md` e `CHANGELOG.en.md` e envie o tag `vX.Y.Z`. O GitHub Actions gera, assina e publica; os apps instalados atualizam a partir daí. Os testes precisam passar antes. A etiqueta `installer` num PR gera um instalador de teste, sem assinatura, e o deixa nos arquivos daquela execução.

## Roteiro

O que falta fazer, em ordem, está em [openspec/ROADMAP.md](openspec/ROADMAP.md).

## Licença

[MIT](LICENSE). Componentes de terceiros em [THIRD_PARTY.md](THIRD_PARTY.md).
