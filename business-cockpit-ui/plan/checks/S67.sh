#!/bin/sh
set -e
# Proves: BE-016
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
# The browser tests run before Maven: Testcontainers removes its Docker network some seconds after
# Maven ends, and Chromium then cancels the requests that run at that moment (ERR_NETWORK_CHANGED).
npx playwright test --grep "TF-014|NOTI-001|NOTI-002|NOTI-003"
cd "$backend"
sh "$ui/plan/checks/mvn.sh" verify -Dit.test=NotificationMailIT
