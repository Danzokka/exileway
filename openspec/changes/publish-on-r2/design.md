## Context
O `release.yml` separa a compilação da publicação, e a chave de assinatura só existe no ambiente `release`. No plano grátis do GitHub, repositório privado não acessa segredos de ambiente.

## Goals / Non-Goals
**Goals:** baixar e atualizar sem login; nenhuma versão pela metade; código privado sem quebrar quem já instalou.
**Non-Goals:** site do produto; canal beta; estatística de downloads.

## Decisions
- **Um Worker em `workers.dev` na frente do bucket.** Não há domínio na conta, e o endereço `r2.dev` tem limite de acesso e não é para produção. O Worker só lê o bucket e responde `latest.json` e instaladores.
- **O endereço não pode mudar depois.** Ele fica gravado em cada app instalado. Se um domínio vier, entra como segundo endereço na lista do atualizador, e o Worker continua no ar.
- **Arquivos por versão, `latest.json` por último.** `v0.2.2/exileway-setup.exe` nunca é sobrescrito; só o `latest.json` muda, com cache curto. Um download fixo `exileway-setup.exe` serve o README; ele não é um arquivo do bucket: o Worker lê a versão no `latest.json` e entrega o instalador dela, então uma única gravação troca os dois.
- **Segredos do repositório no lugar dos de ambiente.** A chave de assinatura fica no job `publish`, que não executa código de terceiros além do assinador. O token do R2 grava só nesse bucket e fica num job à parte, `publish-r2`, que não vê a chave nem escreve no repositório.
- **O `publish-r2` roda depois da release do GitHub.** Se ele falhar, a release já saiu e só ele é repetido. Sem as variáveis ou os segredos, nada é enviado e a publicação de hoje não muda.
- **O `latest.json` do R2 é escrito por `scripts/publish_r2.py`.** O `sign.sh` continua gerando o do GitHub, e o programa troca só o endereço do instalador na cópia que vai para o R2. As duas publicações convivem na passagem.
- **Envio pela API S3 do R2** com o `aws` que já vem no runner, por `scripts/publish_r2.py`. Cada arquivo da versão vai com `If-None-Match: *`, e o próprio R2 recusa o que já existe.
- **O Worker só conhece cinco nomes:** `latest.json`, `exileway-setup.exe` e, por versão, o instalador, a assinatura (`.sig`) e `notes.md`. A assinatura é pública (também está no `latest.json`) e fica à mostra para a conferência depois do envio.
- **A assinatura do Tauri não muda.** Quem invadir o bucket não consegue instalar nos apps um arquivo que o projeto não assinou.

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
- A assinatura não inclui o número da versão: quem invadir o bucket pode anunciar um instalador antigo, assinado, com número novo → token só desse bucket; avaliar `--app-version` e `requireSignedVersion` do Tauri numa change própria.

## Fontes
Lidas em 26/12/2026.
- `get` do R2 aceita os cabeçalhos do pedido para o `Range`, e `If-Range` não é aceito: https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
- Resposta parcial e erro 10039 para trecho fora do arquivo: https://developers.cloudflare.com/r2/api/workers/workers-api-usage/
- `PutObject` com `If-None-Match: *` devolve 412 quando o arquivo existe. A página não confirma no `PutObject` a soma extra que o `aws` manda por padrão, por isso ela fica desligada: https://developers.cloudflare.com/r2/api/s3/api/ e https://docs.aws.amazon.com/sdkref/latest/guide/feature-dataintegrity.html
- Região `auto` e endereço da API: https://developers.cloudflare.com/r2/examples/aws/aws-cli/
- Token limitado a um bucket, com *Object Read & Write*: https://developers.cloudflare.com/r2/api/tokens/
- O R2 exige assinatura, com cota grátis de 10 GB, 1 milhão de gravações e 10 milhões de leituras por mês, sem cobrança de saída: https://developers.cloudflare.com/r2/get-started/ e https://developers.cloudflare.com/r2/pricing/
- `r2.dev` tem limite de acesso e não é para produção: https://developers.cloudflare.com/r2/buckets/public-buckets/
- Plano grátis do Workers: 100 mil pedidos por dia, erro 1027 acima disso: https://developers.cloudflare.com/workers/platform/limits/
- A Cloudflare descreve o `workers.dev` como feito para projeto pessoal e recomenda rota ou domínio próprio em produção; o risco fica aceito enquanto não há domínio: https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- Chaves do `wrangler.jsonc`: https://developers.cloudflare.com/workers/wrangler/configuration/
- `secrets` não existe em `if`, e `vars` existe: https://docs.github.com/en/actions/reference/workflows-and-actions/contexts
- No GitHub Free, segredo de ambiente só em repositório público: https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
- `aws`, Python e Node do runner: https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md
- Formato do `latest.json` e ordem dos endereços do atualizador: https://v2.tauri.app/plugin/updater/

## Open Questions
- Licença das versões novas; o que já saiu sob MIT continua assim.
