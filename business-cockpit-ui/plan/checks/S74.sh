#!/bin/sh
set -e
# Proves: PKG-011, PKG-024, PKG-025, PKG-032, PKG-036, PKG-037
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
sh "$ui/plan/checks/mvn.sh" verify -Dit.test=UserInterfaceRouteIT
unzip -l types/target/business-cockpit-ui-types-*.jar | grep -q "com/acme/cockpit/ui/UiUriTypes.class"
cd "$ui"
test -f renovate.json
node --test scripts/test/renovate.test.mjs
node --test "jars/*.test.mjs"
docker build -q -t acme/business-cockpit-ui:check -f nginx/Dockerfile . >/dev/null
node --test "nginx/*.test.mjs"
