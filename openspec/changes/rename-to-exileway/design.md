## Context
O app grava builds, configurações, coleta e arte dentro da própria pasta de instalação. As escolhas da tela ficam no `localStorage` do WebView, ligado ao identificador do app, que até a 0.2.1 era `dev.poe2lab.app`.

## Goals / Non-Goals
**Goals:** nome novo em tudo, inclusive no código; nenhum dado perdido na passagem.
**Non-Goals:** logotipo novo; mudar os dados de pasta.

## Decisions
- **O identificador passa a `dev.exileway.app`, e a chave do `localStorage` a `exileway`.** Antes de abrir a janela, o app move a pasta antiga do WebView, se a nova não existir. Se ela estiver em uso, essa abertura ainda usa o identificador antigo e a próxima tenta de novo. A chave antiga é lida uma vez.
- **A pasta `design` vira `ui`.** O instalador renomeia a que já existe, com a coleta e a arte.
- **A chave de assinatura fica.** Os apps instalados só aceitam atualização assinada por ela.
- **O instalador faz a passagem.** Ele acha a instalação antiga pelo registro, fecha o app, copia os dados para a pasta nova e só depois de conferir a cópia remove a antiga.
- **O CLI é `exway.exe`.** O Windows não diferencia `ExileWay.exe` de `exileway.exe` na mesma pasta.
- **Só `EXILEWAY_ROOT` é aceito.** A variável antiga só servia para desenvolver.

## Risks / Trade-offs
- A cópia pode falhar no meio → a pasta antiga só sai depois de a cópia terminar sem erro; se falhar, ela fica e o instalador avisa.
- O MCP configurado aponta para o executável antigo → avisar no app e nas notas da versão.
- O nome pode ter registro de marca → conferir antes de publicar.
