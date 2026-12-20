#!/bin/sh
set -e
# Proves: PKG-059, BE-031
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
grep -q "user-interface.uri" application/src/main/resources/config/application-ui-dev-server.yaml
sh "$ui/plan/checks/mvn.sh" verify -Dit.test=UserInterfaceRouteIT
cd "$ui"
npm run build -w packages/ui
test -z "$(ls packages/ui/dist | grep -v -E "^(assets|index.html|favicon.*)$")"
