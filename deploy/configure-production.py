#!/usr/bin/env python3
"""Create a private Compose env file, or remove the initial password after setup."""
import argparse
import os
from pathlib import Path
import re
import secrets
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument("--clear-admin-password", action="store_true")
args = parser.parse_args()
target = Path(__file__).resolve().parent.parent / ".env.production"

if args.clear_admin_password:
    if not target.exists():
        raise SystemExit("Arquivo .env.production não encontrado.")
    content = target.read_text(encoding="utf-8")
    if not re.search(r"^INITIAL_ADMIN_PASSWORD=", content, re.M):
        raise SystemExit("Variável de senha inicial não encontrada.")
    content = re.sub(r"^INITIAL_ADMIN_PASSWORD=.*$", "INITIAL_ADMIN_PASSWORD=", content, flags=re.M)
    fd, temporary = tempfile.mkstemp(dir=target.parent, prefix=".env.production.")
    with os.fdopen(fd, "w", encoding="utf-8") as output:
        output.write(content)
    os.replace(temporary, target)
    print("Senha inicial removida do arquivo. Recrie o serviço api para removê-la também do contêiner.")
    raise SystemExit(0)

if target.exists():
    raise SystemExit("O arquivo .env.production já existe. Ele foi preservado.")
host = input("Domínio HTTPS (ex. seu-nome.duckdns.org): ").strip().lower()
if not re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host):
    raise SystemExit("Informe um domínio válido, sem https:// ou barras.")
email = input("E-mail do administrador: ").strip().lower()
if not re.fullmatch(r"[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}", email):
    raise SystemExit("E-mail inválido.")
name = input("Nome do administrador: ").strip()
if not name or len(name) > 100 or any(c in name for c in "'\r\n\\$"):
    raise SystemExit("Informe um nome de até 100 caracteres, sem aspas simples ou caracteres especiais de configuração.")
password = secrets.token_urlsafe(24)
content = (
    f"PUBLIC_HOST={host}\n"
    f"POSTGRES_PASSWORD={secrets.token_hex(32)}\n"
    f"INITIAL_ADMIN_EMAIL={email}\n"
    f"INITIAL_ADMIN_NAME='{name}'\n"
    f"INITIAL_ADMIN_PASSWORD={password}\n"
)
fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w", encoding="utf-8") as output:
    output.write(content)
print("Configuração privada criada em .env.production.")
print(f"Senha inicial do administrador, salve agora em um gerenciador de senhas: {password}")
