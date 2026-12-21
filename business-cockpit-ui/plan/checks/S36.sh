#!/bin/sh
set -e
# Proves: PKG-050, PKG-051, PKG-053, PKG-056, PKG-065, PKG-057
test -f e2e/modules/angular-module/angular.json
npm ci
npm run build --workspaces --if-present
node --test "packages/bc-module-kit/test/*.test.mjs"
npx playwright test e2e/module-host.spec.ts
