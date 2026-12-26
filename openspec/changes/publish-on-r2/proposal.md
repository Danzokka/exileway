## Why
O código vai ficar privado, e os apps instalados buscam atualização nas releases deste repositório. Sem outro endereço, eles param de se atualizar e ninguém mais baixa o app. Issue #27.

## What Changes
- Instalador, notas e `latest.json` passam a ser publicados no Cloudflare R2, servidos por um Worker, sem domínio próprio por enquanto.
- O app passa a consultar esse endereço.
- A 0.2.2 sai no GitHub e no R2, para os apps instalados aprenderem o endereço novo.
- Depois de uma atualização confirmada só pelo R2, o repositório fica privado.

## Capabilities

### New Capabilities
- `release-delivery`: publicar versões e atualizar o app instalado.

### Modified Capabilities

## Impact
- `.github/workflows/release.yml` e `check.yml`, `scripts/publish_r2.py`, `delivery/`, `tauri.conf.json`, README.
- Conta Cloudflare com R2 e Workers.
