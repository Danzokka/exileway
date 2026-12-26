## 1. Conta
- [ ] 1.1 Criar o bucket e o Worker que o serve
- [ ] 1.2 Criar um token que grave só nesse bucket e guardar os segredos no repositório
- [ ] 1.3 Guardar uma cópia da chave de assinatura fora do computador

## 2. Publicação
- [x] 2.1 `scripts/publish_r2.py` escreve o `latest.json` do R2 com o endereço novo, e o do GitHub, feito pelo `sign.sh`, não muda
- [ ] 2.2 `release.yml` envia o instalador, confere o download e só então troca o `latest.json` (código pronto e testado sem a conta; falta rodar no R2)
- [x] 2.3 Recusar a publicação de uma versão que já existe
- [ ] 2.4 `tauri.conf.json` e README apontam para o endereço novo (espera o endereço existir; linhas exatas em `delivery/RUNBOOK.md`)
- [x] 2.5 Código e testes do Worker, em `delivery/`
- [x] 2.6 Passo a passo da conta, do teste e da volta, em `delivery/RUNBOOK.md`

## 3. Passagem
- [ ] 3.1 Publicar a 0.2.2 no GitHub e no R2, e atualizar um Windows com a 0.2.1
- [ ] 3.2 Publicar a versão seguinte só no R2 e confirmar a atualização
- [ ] 3.3 Tornar o repositório privado e conferir o download sem login
