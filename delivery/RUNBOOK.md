# Ligar a publicação no Cloudflare R2

O código está pronto e desligado. Enquanto as variáveis do passo 4 não existirem, a publicação continua só no GitHub. As decisões e as fontes estão em `openspec/changes/publish-on-r2/design.md`.

Siga na ordem. O endereço do passo 3 fica gravado em cada app instalado: **não o troque depois da primeira versão publicada com ele**.

## 1. Guardar a chave de assinatura

Sem esta chave, nenhum app instalado aceita outra versão. O GitHub não mostra um segredo já salvo, então ele não serve de cópia.

1. Ache o arquivo da chave privada criado pelo `tauri signer generate`, o `.pub` que veio com ele e a senha.
2. Confira que o conteúdo do `.pub` é igual ao `pubkey` de `app/src-tauri/tauri.conf.json`.
3. Guarde a chave e a senha fora deste computador, por exemplo num gerenciador de senhas e num pendrive guardado.
4. Teste a cópia, não o original. O comando pede a senha e precisa terminar criando `teste.txt.sig`:

       npm ci --prefix scripts/signer --ignore-scripts
       echo teste > /tmp/teste.txt
       scripts/signer/node_modules/.bin/tauri signer sign -f /caminho/da/copia.key /tmp/teste.txt

Se a chave não existir em lugar nenhum além do GitHub, pare aqui: é preciso resolver isso antes de fechar o repositório.

## 2. Criar o bucket

1. Crie a conta em <https://dash.cloudflare.com> e ligue a verificação em duas etapas.
2. Abra **R2 object storage → Overview** e conclua a assinatura do R2. Há cota grátis; o que passar dela é cobrado.
3. **Create bucket**, com o nome `exileway-releases`, local automático, sem jurisdição, classe Standard.
4. Não ligue o acesso público (`r2.dev`) nem um domínio: quem entrega os arquivos é o Worker.
5. Anote o **Account ID**, que aparece em **Account Details** na mesma página.

## 3. Criar o endereço

1. Em **Workers & Pages**, em **Your subdomain**, escolha o subdomínio da conta. É a parte `CONTA` do endereço, para sempre.
2. Na raiz do repositório, num computador seu (o segundo comando abre o navegador para você entrar):

       npx wrangler@4.177.0 deploy --config delivery/wrangler.jsonc --dry-run
       npx wrangler@4.177.0 login
       npx wrangler@4.177.0 deploy --config delivery/wrangler.jsonc

3. O endereço fica `https://exileway.CONTA.workers.dev`. Com o bucket vazio, confira:

       curl -i https://exileway.CONTA.workers.dev/latest.json          # 404
       curl -i -X PUT https://exileway.CONTA.workers.dev/latest.json   # 405

## 4. Token, segredos e variáveis

1. Em **R2 object storage → Overview → Account Details**, clique em **Manage**, ao lado de **API Tokens**, e em **Create Account API token**.
2. Permissão **Object Read & Write**, limitada só ao bucket `exileway-releases`.
3. Copie o **Access Key ID** e o **Secret Access Key**. O segundo só aparece uma vez.
4. No GitHub, em **Settings → Secrets and variables → Actions**, crie no repositório, e não no ambiente `release`:

| Aba | Nome | Valor |
|---|---|---|
| Secrets | `R2_ACCESS_KEY_ID` | o Access Key ID |
| Secrets | `R2_SECRET_ACCESS_KEY` | o Secret Access Key |
| Variables | `R2_ACCOUNT_ID` | o Account ID |
| Variables | `R2_BUCKET` | `exileway-releases` |
| Variables | `R2_PUBLIC_URL` | `https://exileway.CONTA.workers.dev`, sem barra no fim |

A partir daqui, o próximo tag já publica nos dois lugares.

## 5. Apontar o app e publicar a 0.2.2

Só depois de os passos 1 a 4 funcionarem.

1. Em `app/src-tauri/tauri.conf.json`, em `plugins.updater.endpoints`, troque

       "https://github.com/Danzokka/exileway/releases/latest/download/latest.json"

   por

       "https://exileway.CONTA.workers.dev/latest.json"

2. No `README.md` e no `README.pt-BR.md`, no passo 1 da instalação, troque `https://github.com/Danzokka/exileway/releases/latest` por `https://exileway.CONTA.workers.dev/exileway-setup.exe`.
3. Suba a versão, escreva as mudanças e envie o tag, como sempre. A 0.2.2 sai no GitHub e no R2.
4. Em **Actions**, confira que o job `publish-r2` rodou e terminou em `publicado: 0.2.2`. Se ele foi pulado, falta uma variável; se avisou, falta um segredo.
5. Confira de fora, sem login:

       curl -s https://exileway.CONTA.workers.dev/latest.json
       curl -fLO https://exileway.CONTA.workers.dev/exileway-setup.exe && sha256sum exileway-setup.exe

   O SHA-256 precisa ser o mesmo do instalador da release do GitHub.
6. Num Windows com a 0.2.1, atualize pelo app e abra a 0.2.2.

## 6. Publicar só no R2 e fechar o código

1. No `release.yml`, apague o passo `gh release create` e troque `contents: write` por `contents: read`.
2. Publique a versão seguinte e confirme num Windows que a 0.2.2 se atualiza. **Não siga sem isso.**
3. Espere alguns dias. Quem ainda estiver na 0.2.1 depois do fechamento terá de baixar o instalador de novo.
4. Crie `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` também como segredos do repositório e tire a linha `environment: release` do `release.yml`: no GitHub Free, repositório privado não lê segredo de ambiente.
5. Torne o repositório privado, baixe o instalador sem login e publique mais uma versão para confirmar que a assinatura ainda funciona.

## Quando algo dá errado

**O job `publish-r2` falhou.** Quem usa o app não viu nada: o `latest.json` é o último a mudar. Leia o erro, corrija e veja se a pasta `vX.Y.Z/` ficou no bucket. Se ficou, e só se o `latest.json` publicado **não** for dessa versão, apague a pasta no painel do R2. Depois use **Re-run failed jobs**, que repete só este job.

**A versão já existe.** Uma versão publicada nunca é trocada. Suba o número e publique outra.

**A versão nova está com defeito.** No painel do R2, baixe o `latest.json` da pasta da versão anterior e envie-o para a raiz do bucket. Em cerca de um minuto, o download e a atualização voltam para ela. Quem já instalou a versão com defeito não volta sozinho: publique uma correção com número maior.

**O Worker novo está com defeito.** `npx wrangler@4.177.0 rollback --config delivery/wrangler.jsonc` volta para o anterior.

**Desistir do R2.** Até o fechamento do código, apague a variável `R2_BUCKET`, devolva o endereço do GitHub ao `tauri.conf.json` e publique. Mantenha o Worker e o bucket no ar com essa versão no `latest.json`: a 0.2.2 só procura lá.

**O token vazou.** Revogue-o no painel, crie outro e troque os dois segredos. Quem o tiver pode apagar ou trocar arquivos, mas os apps recusam o que não tem a assinatura. Confira também o instalador do site, porque quem baixa pela primeira vez não tem essa proteção.

## Testar sem publicar

    node --test delivery/worker.test.mjs
    python3 -m unittest discover -s scripts -p '*_test.py'

Com `target/windows` já assinado pelo `sign.sh`, este comando mostra o que seria enviado, sem usar a rede:

    R2_ACCOUNT_ID=x R2_BUCKET=x R2_PUBLIC_URL=https://exemplo.workers.dev python3 scripts/publish_r2.py --dry-run
