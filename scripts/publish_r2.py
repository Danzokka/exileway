#!/usr/bin/env python3
"""Publica no Cloudflare R2 o que o sign.sh deixou em target/windows. Passo a passo em delivery/RUNBOOK.md.

Usa R2_ACCOUNT_ID, R2_BUCKET, R2_PUBLIC_URL e as credenciais AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

FOLDER = Path(__file__).resolve().parent.parent / "target/windows"
INSTALLER = "exileway-setup.exe"


class PublishError(Exception):
    pass


def aws(account, bucket, key, path, *options):
    command = ["aws", "s3api", "put-object", "--endpoint-url", f"https://{account}.r2.cloudflarestorage.com",
               "--bucket", bucket, "--key", key, "--body", str(path), *options]
    # o R2 não documenta no PutObject a soma extra que o aws passou a mandar por padrão
    env = {**os.environ, "AWS_DEFAULT_REGION": "auto", "AWS_REQUEST_CHECKSUM_CALCULATION": "WHEN_REQUIRED"}
    done = subprocess.run(command, env=env, capture_output=True, text=True)
    if done.returncode:
        if "PreconditionFailed" in done.stderr:
            raise PublishError(f"{key} já existe no bucket e não pode ser sobrescrito")
        raise PublishError(f"o envio de {key} falhou: {done.stderr.strip()}")


def digest(stream):
    return hashlib.file_digest(stream, "sha256").hexdigest()


def download_digest(url):
    # a Cloudflare pode barrar o User-Agent padrão do Python
    request = urllib.request.Request(url, headers={"User-Agent": "exileway-publish"})
    with urllib.request.urlopen(request, timeout=60) as answer:
        return digest(answer)


def prepare(folder, public_url):
    """Confere os arquivos e escreve o latest.json do R2; devolve a versão e o caminho dele."""
    if not re.fullmatch(r"https://[a-z0-9.-]+", public_url):
        raise PublishError("R2_PUBLIC_URL precisa ser https://endereço, sem barra no fim")
    latest = json.loads((folder / "latest.json").read_text("utf-8"))
    version = latest["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise PublishError(f"versão inválida no latest.json: {version}")
    windows = latest["platforms"]["windows-x86_64"]
    if windows["signature"] != (folder / f"{INSTALLER}.sig").read_text("utf-8"):
        raise PublishError("a assinatura do latest.json não é a do instalador")
    windows["url"] = f"{public_url}/v{version}/{INSTALLER}"
    path = folder / "latest-r2.json"
    path.write_text(json.dumps(latest, ensure_ascii=False, indent=2) + "\n", "utf-8")
    return version, path


def publish(folder, public_url, put, fetch=download_digest, dry_run=False):
    version, latest = prepare(folder, public_url)
    # o instalador vai primeiro: é ele que recusa uma versão que já existe
    public = [INSTALLER, f"{INSTALLER}.sig", "notes.md"]
    files = [(f"v{version}/{name}", folder / name) for name in public]
    if missing := [path.name for _, path in files if not path.is_file()]:
        raise PublishError(f"falta em {folder}: {', '.join(missing)}")
    if dry_run:
        for key, path in [*files, (f"v{version}/latest.json", latest)]:
            print(f"enviaria {key} ({path.stat().st_size} bytes), só se não existir")
        for key, _ in files:
            print(f"conferiria {public_url}/{key}")
        print(f"trocaria latest.json pela versão {version}")
        return
    # a cópia do latest.json na pasta da versão serve para voltar atrás
    for key, path in [*files, (f"v{version}/latest.json", latest)]:
        put(key, path, "--if-none-match", "*")
        print(f"enviado: {key}", flush=True)
    for key, path in files:
        with path.open("rb") as local:
            if fetch(f"{public_url}/{key}") != digest(local):
                raise PublishError(f"{public_url}/{key} não é igual ao arquivo enviado")
        print(f"conferido: {public_url}/{key}", flush=True)
    # única gravação que as pessoas veem: o Worker tira daqui também o instalador de nome fixo
    put("latest.json", latest)
    print(f"publicado: {version}")


def main():
    parser = argparse.ArgumentParser(description="Publica a versão assinada no Cloudflare R2.")
    parser.add_argument("--dry-run", action="store_true", help="confere os arquivos e mostra o que faria, sem usar a rede")
    options = parser.parse_args()
    try:
        account, bucket, public_url = (os.environ[name] for name in ("R2_ACCOUNT_ID", "R2_BUCKET", "R2_PUBLIC_URL"))
        publish(FOLDER, public_url, lambda key, path, *more: aws(account, bucket, key, path, *more), dry_run=options.dry_run)
    except KeyError as error:
        sys.exit(f"publicação no R2: falta {error}")
    except (PublishError, OSError, ValueError) as error:
        sys.exit(f"publicação no R2: {error}")


if __name__ == "__main__":
    main()
