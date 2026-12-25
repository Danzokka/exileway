## 1. Dados
- [x] 1.1 Assinatura do item, com testes de craft e de item igual

## 2. Tela
- [x] 2.1 Pôr, criar e tirar etiqueta
- [x] 2.2 Filtros

## 3. Overlay
- [x] 3.1 Etiquetas do item medido no cartão, sem controle novo
- [ ] 3.2 Conferir o cartão no Windows, com o jogo aberto

## Fica para `sell-first`
- O cenário "Guardar" (a pilha sai das sugestões de venda) só vale quando `sell-first` existir. A etiqueta já é gravada como `keep`: na tela, `pileMark(nome).tags.includes('keep')`; no Rust, `item_tags::open(root, &[], None)?.piles`.
- O painel "Caindo de preço, venda primeiro", que já existe no Stash, ainda mostra pilhas com "Guardar". `sell-first` precisa tirá-las dele também.
