#!/bin/sh
set -e
# Proves: BE-001, BE-035, PKG-068, BE-024, BE-025, BE-002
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
grep -q "verdaccio/verdaccio:[0-9]" docker-compose.yaml
test ! -f package.json
sh "$ui/plan/checks/mvn.sh" verify
ls types/target/business-cockpit-ui-types-*.jar
