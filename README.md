# poe2-lab

Laboratório de builds de Path of Exile 2 para Windows. Lê o personagem salvo no [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), roda o mesmo motor de cálculo e mostra o que mais melhora a sua build.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Instalar

1. Baixe o `poe2-lab-setup.exe` da [última release](https://github.com/Danzokka/poe2-lab/releases/latest). O instalador não tem assinatura da Microsoft: no aviso do SmartScreen, clique em Mais informações e em Executar assim mesmo.
2. No Path of Building para PoE2, importe o seu personagem e salve o build.
3. Abra o poe2-lab e escolha o build.

Instala em `%LOCALAPPDATA%\Programs\poe2-lab`, sem administrador, e se atualiza sozinho.

## O que faz

- **Painéis** do personagem: dano, defesa, atributos, equipamento, gemas, árvore, progressão por nível.
- **Próximos passos** com o ganho de cada um, medido e não estimado.
- **Laboratório**: muda mod, item, gema ou nível e vê o resultado na hora.
- **Compras**: pesa cada mod possível de um espaço para o seu personagem e abre uma busca no trade com esses pesos. Depois, mede os itens que você copiar.
- **Build seguida**: compara você com cada etapa de um guia do Mobalytics, pelo arquivo do planner do jogo.
- **Assistente**: responde sobre build, itens e mecânica fazendo as contas no Path of Building.

### Assistente

Usa o [Claude Code](https://code.claude.com/docs) ou o [Codex](https://developers.openai.com/codex) que você já tem instalado e logado. O app não pede chave de API. A pergunta e os dados do personagem vão para o agente que você escolher, pela sua conta. Ele só recebe as ferramentas do laboratório e a pesquisa na web: sem terminal e sem acesso aos seus arquivos.

### Trade e regras da GGG

O app **não chama a API do trade nem a da conta**: ele só monta links, e quem pesquisa e compra é você. A [documentação da GGG](https://www.pathofexile.com/developer/docs) não libera essas APIs para terceiros. Ele também não lê nem toca no jogo; a área de transferência só é lida quando você liga o acompanhamento, e só textos de item são usados.

## Terminal

O `poe2lab.exe` fica na pasta do app.

    poe2lab char                                  # personagem
    poe2lab calc --mod "30% increased Attack Speed"
    poe2lab upgrades Boots --goal defence --max "5 chaos"
    poe2lab rate item1.txt item2.txt              # ou "-" para ler da entrada
    poe2lab lookup execute --kind support
    poe2lab ask "o que trava o meu dano?"
    poe2lab builds | use NOME | plans | collect
    poe2lab --help

### MCP

As mesmas ferramentas em qualquer agente:

    claude mcp add poe2lab -- "%LOCALAPPDATA%\Programs\poe2-lab\poe2lab.exe" mcp

## Desenvolver

Linux ou WSL, com Rust, gcc, make, `libwebkit2gtk-4.1-dev` e `libgtk-3-dev`.

    scripts/vendor.sh                             # Path of Building, LuaJIT e luautf8
    cargo run --release -p poe2lab-app
    cargo test --workspace                        # e --ignored para os que usam o motor

| Pasta | O quê |
|---|---|
| `engine/calc.lua` | conversa com o Path of Building sem interface |
| `crates/core` | coleta, conselhos, links de trade, ferramentas, MCP e assistente |
| `crates/cli` | o `poe2lab` |
| `app/src-tauri` | a janela e o atualizador |
| `design` | as telas; `notes.json` guarda o que o Path of Building não calcula |

Instalador: `scripts/package.sh`, com `cargo-xwin`, `mingw-w64`, `nsis` e `rsync`. Depois de um patch que mude a árvore: `python3 design/tree_data.py && python3 design/assets.py`.

### Publicar

Suba a versão em `Cargo.toml`, descreva em `CHANGELOG.md` e envie o tag `vX.Y.Z`. O GitHub Actions gera, assina e publica; os apps instalados atualizam a partir daí.

## Licença

[MIT](LICENSE). Componentes de terceiros em [THIRD_PARTY.md](THIRD_PARTY.md).
