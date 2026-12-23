#!/bin/sh
set -e
# Proves: BE-003, BE-014, BE-028, BE-012, BE-006, BE-037
ui="$(pwd)"
backend="$(cd ../business-cockpit-backend && pwd)"
# start the local registry only if it does not run yet, and stop only what this script started
if ! curl -sf http://localhost:4873/-/ping >/dev/null; then
  (cd "$backend" && docker compose up -d verdaccio)
  trap '(cd "$backend" && docker compose stop verdaccio)' EXIT
  timeout 60 sh -c 'until curl -sf http://localhost:4873/-/ping >/dev/null; do sleep 2; done'
fi
npm ci
npm run publish:snapshot
cd "$backend"
grep -q "mongo:8.2" docker-compose.yaml
test -f application/src/test/java/com/acme/cockpit/CockpitApplicationIT.java
sh "$ui/plan/checks/mvn.sh" verify -Dit.test=CockpitApplicationIT
