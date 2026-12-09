#!/bin/bash
# Doppio clic su macOS: compila e apre il gioco nel browser. Richiede Node.js installato.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then echo "Serve Node.js: https://nodejs.org"; read -r -p "Invio per chiudere."; exit 1; fi
[ -d node_modules ] || npm ci || { read -r -p "Installazione fallita. Invio per chiudere."; exit 1; }
node scripts/presenta.mjs "$@"
