#!/bin/sh
set -e
# Proves: PKG-034
for f in react vue angular; do node -e "const p=require('./packages/bc-dev-shell-$f/package.json'); if (!p.peerDependencies||!p.dependencies['@acme/bc-module-kit']||!p.dependencies['@acme/bc-theme']) process.exit(1)"; done
npx playwright test --grep "DS-001|DS-002|DS-003|DS-028|DS-004"
