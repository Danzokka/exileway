## 1. Conta
- [ ] 1.1 Criar o bucket e o Worker que o serve
- [ ] 1.2 Criar um token que grave só nesse bucket e guardar os segredos no repositório
- [ ] 1.3 Guardar uma cópia da chave de assinatura fora do computador

## 2. Publicação
- [ ] 2.1 `sign.sh` escreve o `latest.json` com o endereço novo
- [ ] 2.2 `release.yml` envia o instalador, confere o download e só então troca o `latest.json`
- [ ] 2.3 Recusar a publicação de uma versão que já existe
- [ ] 2.4 `tauri.conf.json` e README apontam para o endereço novo

## 3. Passagem
- [ ] 3.1 Publicar a 0.2.2 no GitHub e no R2, e atualizar um Windows com a 0.2.1
- [ ] 3.2 Publicar a versão seguinte só no R2 e confirmar a atualização
- [ ] 3.3 Tornar o repositório privado e conferir o download sem login
