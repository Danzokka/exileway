## 1. Rust
- [x] 1.1 Incluir `tauri-plugin-global-shortcut` e o campo do atalho em `Settings`, lendo arquivos antigos sem o campo
- [x] 1.2 Ler a área de transferência no evento da tecla, filtrar item e enviar à tela; remover `copied_item`
- [x] 1.3 Registrar, trocar e desligar o atalho, devolvendo erro quando estiver em uso
- [x] 1.4 Testar o filtro de item e a leitura das configurações antigas

## 2. Tela
- [x] 2.1 Trocar "Acompanhar o que eu copiar" pela explicação do atalho e tirar o `setInterval`
- [x] 2.2 Campo para gravar, trocar e desligar o atalho nas configurações
- [x] 2.3 Atualizar README e CHANGELOG

## 3. Conferir
- [ ] 3.1 No Windows, com o jogo aberto: copiar, apertar, segurar, atalho em uso e desligado
- [ ] 3.2 No jogo: medir uma pilha do stash dez vezes seguidas; o `shortcut.log` deve mostrar "copied" em todas
- [x] 3.3 Tentar de novo quando o Windows recusar tirar o item do histórico e anotar o código do erro no `shortcut.log`
- [ ] 3.4 Com o código do erro, conferir por que o log mostra "history failed"
