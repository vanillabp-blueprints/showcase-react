#!/bin/sh
set -e
# Proves: PKG-044, PKG-035, PKG-045, PKG-019, PKG-002, PKG-062
test -f package-lock.json
test -z "$(find packages -name package-lock.json -not -path "*/node_modules/*")"
node -e 'const w=require("./package.json").workspaces.join(" "); if (w!=="packages/bc-types packages/bc-module-kit packages/bc-module-host packages/bc-theme packages/ui packages/bc-dev-shell-* e2e/compare") process.exit(1)'
grep -q '"@hey-api/openapi-ts": "[0-9]' packages/bc-types/package.json
npm ci
npm run build
test -d packages/ui/src/api/generated
git check-ignore -q packages/ui/src/api/generated
ls jars/target/business-cockpit-ui-*.jar
