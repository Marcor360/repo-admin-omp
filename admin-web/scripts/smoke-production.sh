#!/usr/bin/env bash
# Arranca la imagen de producción y comprueba que sirve el panel y la API.
# Uso: bash scripts/smoke-production.sh <imagen>
set -euo pipefail

image="${1:?Uso: smoke-production.sh <imagen>}"
container="$(docker run -d -p 127.0.0.1::8080 "$image")"

cleanup() {
  local status=$?
  [ "$status" -eq 0 ] || docker logs "$container" || true
  docker rm -f "$container" >/dev/null
  exit "$status"
}
trap cleanup EXIT

base="http://$(docker port "$container" 8080/tcp)"

expect() {
  local path="$1" expected="$2" actual
  actual="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$base$path" || true)"
  echo "$path -> $actual"
  [[ "$actual" == "$expected"* ]] || { echo "Se esperaba: $expected" >&2; return 1; }
}

for _ in {1..30}; do
  curl -s -o /dev/null "$base/" && break
  [ "$(docker inspect -f '{{.State.Running}}' "$container")" = true ] || break
  sleep 1
done

expect / '200 text/html'
expect /congregations/prueba '200 text/html'
expect /api/me '401 application/json'
