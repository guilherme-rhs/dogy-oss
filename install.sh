#!/bin/sh
# Installs Dogy on Mac or Linux. It needs only Docker.
# Instala a Dogy no Mac ou no Linux. Precisa só do Docker.
#
#   sh install.sh                             this computer, http://localhost:3000
#   sh install.sh --port 3001                 this computer, another port
#   sh install.sh --domain dogy.example.com   server, with HTTPS
set -eu
cd "$(dirname "$0")"

case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in pt*) PT=1 ;; *) PT= ;; esac
say() { if [ -n "$PT" ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
stop() { say "$@" >&2; exit 1; }

port=3000
domain=
options=$#
while [ $# -gt 0 ]; do
  case "$1" in
    --port) port=${2:-}; [ $# -gt 1 ] && shift ;;
    --domain) domain=${2:-?}; [ $# -gt 1 ] && shift ;;
    *) stop "Opção desconhecida: $1" "Unknown option: $1" ;;
  esac
  shift
done
case "$port" in
  '' | *[!0-9]*) stop "--port pede um número." "--port needs a number." ;;
esac
case "$domain" in
  *[!A-Za-z0-9.-]*) stop "--domain pede só o nome, como dogy.exemplo.com." "--domain needs only the name, like dogy.example.com." ;;
esac

command -v docker >/dev/null 2>&1 ||
  stop "Falta o Docker. Instale e rode de novo: https://docs.docker.com/get-docker/" \
    "Docker is missing. Install it and run this again: https://docs.docker.com/get-docker/"
docker compose version >/dev/null 2>&1 ||
  stop "Falta o Docker Compose: https://docs.docker.com/compose/install/" \
    "Docker Compose is missing: https://docs.docker.com/compose/install/"
docker info >/dev/null 2>&1 ||
  stop "O Docker não respondeu. Abra o Docker, espere ele ligar e rode de novo. No Linux, pode ser preciso usar sudo." \
    "Docker did not answer. Open Docker, wait until it is running and try again. On Linux you may need sudo."

secret() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

if [ -e .env ]; then
  say "Já existe um .env: ele continua como está." "There is already an .env: it stays as it is."
  [ "$options" = 0 ] ||
    say "Para mudar porta ou domínio, edite o .env (veja o README)." "To change the port or the domain, edit .env (see the README)."
else
  if [ -n "$domain" ]; then
    address="https://$domain"
    https="COMPOSE_PROFILES=https
DOGY_DOMAIN=$domain"
  else
    address="http://localhost:$port"
    https=
  fi
  app_secret=$(secret 32)
  db_password=$(secret 24)
  [ ${#app_secret} = 64 ] && [ ${#db_password} = 48 ] ||
    stop "Não consegui criar os segredos." "Could not create the secrets."
  # Only you can read this file.
  (
    umask 077
    cat >.env <<EOF
# Secrets of this installation. Keep a copy in a safe place and never publish it.
# Every other option is in .env.example.
APP_URL=$address
PORT=$port
APP_SECRET=$app_secret
POSTGRES_PASSWORD=$db_password
$https
EOF
  )
  say "Criei o .env com segredos novos." "Created .env with new secrets."
fi

say "Montando e ligando a Dogy. A primeira vez demora vários minutos." \
  "Building and starting Dogy. The first time takes several minutes."
docker compose up -d --build --wait --wait-timeout 600 ||
  stop "A Dogy não ligou. Veja o motivo acima ou em: docker compose logs dogy
Se a porta já está em uso, troque PORT e APP_URL no .env e rode de novo." \
    "Dogy did not start. See the reason above or in: docker compose logs dogy
If the port is already in use, change PORT and APP_URL in .env and run this again."

setup=$(docker compose logs --no-log-prefix dogy 2>/dev/null | tr -d '\r' | sed -n 's/^DOGY_SETUP_URL=//p' | tail -n 1)
# After the first account exists, the old line in the log opens nothing.
if [ -n "$setup" ] && docker compose exec -T dogy curl -s -o /dev/null -w '%{http_code}' -X POST \
  http://127.0.0.1:3000/api/workspace/public | grep -q 404; then
  echo
  say "Pronto. Crie a sua conta neste endereço (ele leva o código de instalação, não mande para ninguém):" \
    "Done. Create your account at this address (it has the installation code, do not share it):"
  printf '\n  %s\n\n' "$setup"
else
  address=$(sed -n 's/^APP_URL=//p' .env | tail -n 1)
  say "Pronto. A Dogy está em $address" "Done. Dogy is at $address"
fi
