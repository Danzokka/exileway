## Context
O `release.yml` separa a compilação da publicação, e a chave de assinatura só existe no ambiente `release`. No plano grátis do GitHub, repositório privado não acessa segredos de ambiente.

## Goals / Non-Goals
**Goals:** baixar e atualizar sem login; nenhuma versão pela metade; código privado sem quebrar quem já instalou.
**Non-Goals:** site do produto; canal beta; estatística de downloads.

## Decisions
- **Um Worker em `workers.dev` na frente do bucket.** Não há domínio na conta, e o endereço `r2.dev` tem limite de acesso e não é para produção. O Worker só lê o bucket e responde `latest.json` e instaladores.
- **O endereço não pode mudar depois.** Ele fica gravado em cada app instalado. Se um domínio vier, entra como segundo endereço na lista do atualizador, e o Worker continua no ar.
- **Arquivos por versão, `latest.json` por último.** `v0.2.2/exileway-setup.exe` nunca é sobrescrito; só o `latest.json` muda, com cache curto. Um download fixo `exileway-setup.exe` serve o README.
- **Segredos do repositório no lugar dos de ambiente**, usados só no job `publish`, que não executa código de terceiros além do assinador. O token do R2 grava só nesse bucket.
- **Envio pela API S3 do R2** com o `aws` que já vem no runner.
- **A assinatura do Tauri não muda.** Quem invadir o bucket não consegue instalar nada nos apps.

## Migration Plan
1. Bucket, Worker e segredos prontos.
2. 0.2.2 no GitHub e no R2, com o app já apontando para o R2.
3. Uma versão seguinte só no R2; confirmar que a 0.2.2 se atualiza.
4. Tornar o repositório privado. Quem ainda estiver na 0.2.1 precisará baixar o instalador de novo.

Volta atrás: até o passo 4, basta publicar de novo no GitHub.

## Risks / Trade-offs
- Perder a conta Cloudflare ou renomear o subdomínio `workers.dev` quebra a atualização → manter os dois fixos.
- O plano grátis do Workers tem cota diária de acessos → acompanhar o uso.
- O build leva uns 17 minutos e passa a gastar a cota de Actions do plano → compilar só em tag.
- Quem não abrir o app antes do passo 4 fica sem aviso → esperar alguns dias entre os passos 2 e 4.

## Open Questions
- Licença das versões novas; o que já saiu sob MIT continua assim.
