#!/usr/bin/env bash
# Copia o banco inteiro, com plantas, fotos e PDFs, e guarda os últimos 30 dias.
set -euo pipefail
PASTA="${PASTA:-backups}"
mkdir -p "$PASTA"
arquivo="$PASTA/ergue-$(date +%Y-%m-%d-%H%M).dump"
pg_dump --format=custom --no-owner --file="$arquivo.parcial" "$DATABASE_URL"
mv "$arquivo.parcial" "$arquivo"
find "$PASTA" -name 'ergue-*.dump' -mtime +30 -delete
echo "Backup gravado: $arquivo"
