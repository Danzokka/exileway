# ExileWay

Laboratório de builds de Path of Exile 2 para Windows. Lê o personagem salvo no [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), roda o mesmo motor de cálculo e mostra o que mais melhora a sua build.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Instalar

1. Baixe o `exileway-setup.exe` da [última release](https://github.com/Danzokka/exileway/releases/latest). O instalador não tem assinatura da Microsoft: no aviso do SmartScreen, clique em Mais informações e em Executar assim mesmo.
2. No Path of Building para PoE2, importe o seu personagem e salve o build.
3. Abra o ExileWay e escolha o build.

Instala em `%LOCALAPPDATA%\Programs\ExileWay`, sem administrador, e se atualiza sozinho.

## O que faz

- **Painéis** do personagem: dano, defesa, atributos, equipamento, gemas, árvore, progressão por nível.
- **Próximos passos** com o ganho de cada um, medido e não estimado.
- **E se**: muda mod, item, gema ou nível e vê o resultado na hora.
- **Compras**: pesa cada mod possível de um espaço para o seu personagem e abre uma busca no trade com esses pesos. Depois, mede os itens que você copiar.
- **Build seguida**: compara você com cada etapa de um guia do Mobalytics, pelo arquivo do planner do jogo.
- **Assistente**: responde sobre build, itens e mecânica fazendo as contas no Path of Building.

### Log do jogo

Se você permitir, o app lê o `Client.txt` que o jogo grava para saber o nível do seu personagem e avisar quando o save do Path of Building ficou para trás. Ele guarda nível, morte, área, troca e o sinal de que houve um pedido de compra, sem o texto. As conversas são descartadas e nada disso sai da sua máquina. Dá para desligar e apagar em Configurações. Por enquanto só reconhece o jogo em inglês.

### Assistente

Usa o [Claude Code](https://code.claude.com/docs) ou o [Codex](https://developers.openai.com/codex) que você já tem instalado e logado. O app não pede chave de API. A pergunta e os dados do personagem vão para o agente que você escolher, pela sua conta. Ele só recebe as ferramentas do laboratório e a pesquisa na web: sem terminal e sem acesso aos seus arquivos.

### Trade e regras da GGG

O app **não chama a API do trade nem a da conta**: ele só monta links, e quem pesquisa e compra é você. A [documentação da GGG](https://www.pathofexile.com/developer/docs) não libera essas APIs para terceiros. Ele não lê a memória do jogo. Com o mouse sobre um item, o atalho (Alt+X, dá para trocar ou desligar) copia o item uma vez, lê a área de transferência uma vez e mostra o resultado sobre o jogo; só textos de item são usados. O atalho da aba do stash (Alt+S) vem desligado: ligado, ele tira uma imagem da janela do jogo a cada aperto, lê os itens na sua máquina e descarta a imagem depois que você confere.

## Terminal

O `exway.exe` fica na pasta do app.

    exway char                                  # personagem
    exway calc --mod "30% increased Attack Speed"
    exway upgrades Boots --goal defence --max "5 chaos"
    exway rate item1.txt item2.txt              # ou "-" para ler da entrada
    exway lookup execute --kind support
    exway ask "o que trava o meu dano?"
    exway builds | use NOME | plans | collect
    exway --help

### MCP

As mesmas ferramentas em qualquer agente:

    claude mcp add exileway -- "%LOCALAPPDATA%\Programs\ExileWay\exway.exe" mcp

## Desenvolver

Linux ou WSL, com Rust, gcc, make, `libwebkit2gtk-4.1-dev` e `libgtk-3-dev`.

    scripts/vendor.sh                             # Path of Building, LuaJIT e luautf8
    cargo run --release -p exileway-app
    cargo test --workspace                        # e --ignored para os que usam o motor

| Pasta | O quê |
|---|---|
| `engine/calc.lua` | conversa com o Path of Building sem interface |
| `crates/exileway-pob` | motor em LuaJIT, personagem, cenários e texto de item |
| `crates/exileway-trade` | buscas e links do trade, sem rede |
| `crates/exileway-core` | pastas, configurações, planner, coleta, conselhos e ferramentas |
| `crates/exileway-assistant` | agente de IA e servidor MCP |
| `crates/exileway-cli` | o `exway` |
| `app/src-tauri` | a janela, o atalho, a janela sobre o jogo e o atualizador |
| `ui` | as telas; `strings.js` traduz os códigos do Rust e `notes.json` guarda o que o Path of Building não calcula |

Instalador: `scripts/package.sh`, com `cargo-xwin`, `mingw-w64`, `nsis` e `rsync`. Depois de um patch que mude a árvore: `python3 ui/tree_data.py && python3 ui/assets.py`.

### Publicar

Suba a versão em `Cargo.toml`, descreva em `CHANGELOG.md` e envie o tag `vX.Y.Z`. O GitHub Actions gera, assina e publica; os apps instalados atualizam a partir daí.

## Roteiro

O que falta fazer, em ordem, está em [openspec/ROADMAP.md](openspec/ROADMAP.md).

## Licença

[MIT](LICENSE). Componentes de terceiros em [THIRD_PARTY.md](THIRD_PARTY.md).
