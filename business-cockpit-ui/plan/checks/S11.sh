#!/bin/sh
set -e
# Proves: BE-032, BE-033, BE-034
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
test -f application/src/main/java/com/acme/cockpit/security/ProviderLogoutHandler.java
sh "$ui/plan/checks/mvn.sh" verify -Dit.test=LogoutIT
