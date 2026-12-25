## Context
A documentação da GGG diz que não há cadastro de aplicativos novos. O stash do PoE2 não consta na API pública.

## Goals / Non-Goals
**Goals:** personagem sempre atual, sem passo manual.
**Non-Goals:** contornar a falta de cadastro.

## Decisions
- **Não construir antes do cadastro.** Até lá valem Path of Building, link e o aviso de save atrasado.
- **Acesso guardado no cofre do Windows**, nunca em arquivo comum.

## Risks / Trade-offs
- O cadastro pode nunca abrir → nada mais depende desta change.

## Open Questions
- Quais dados do PoE2 a API libera.
