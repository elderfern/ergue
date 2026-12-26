#!/usr/bin/env bash
# Restaura um backup num banco separado e compara com o atual. Não mexe no banco em uso.
# Uso: DATABASE_URL=... bash scripts/testar-backup.sh backups/ergue-....dump
set -euo pipefail
teste="ergue_teste_$$"
psql -q "$DATABASE_URL" -c "create database $teste"
trap 'psql -q "$DATABASE_URL" -c "drop database $teste"' EXIT
url="$(sed -E "s#/[^/?]+(\?|\$)#/$teste\1#" <<<"$DATABASE_URL")"
pg_restore --no-owner --exit-on-error --dbname="$url" "$1"
for t in cliente obra orcamento etapa parcela pagamento arquivo; do
  echo "$t: $(psql -At "$url" -c "select count(*) from $t") no backup, $(psql -At "$DATABASE_URL" -c "select count(*) from $t") agora"
done
echo "Restauração funcionou."
