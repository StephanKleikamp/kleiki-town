#!/bin/sh
# Startet den KI-Berater im Hintergrund und nginx im Vordergrund.
set -e

# Der Berater läuft ohne Root-Rechte. Stürzt er ab, startet die Schleife ihn neu;
# das Spiel selbst liefert in der Zwischenzeit weiter nginx aus.
( while true; do su -m -s /bin/sh nginx -c 'exec node /app/server/advisor.js' || true; sleep 1; done ) &

exec nginx -g 'daemon off;'
