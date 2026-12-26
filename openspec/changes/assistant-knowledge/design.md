## Context
O stash fica guardado só na interface; as ferramentas rodam no Rust.

## Goals / Non-Goals
**Goals:** respostas sobre o dinheiro e os planos da pessoa.
**Non-Goals:** consultar anúncios do trade; enviar dados sem pergunta.

## Decisions
- **O stash passa a ser gravado pelo Rust**, para tela, CLI e assistente lerem o mesmo dado.
- **Só leitura.** Mudança continua sendo cartão com aprovação.

## Risks / Trade-offs
- Mover o stash pode perder contagens → levar os dados antigos uma vez, com teste.
