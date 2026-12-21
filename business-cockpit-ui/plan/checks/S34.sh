#!/bin/sh
set -e
# Proves: PKG-006, PKG-009, PKG-017, PKG-020, PKG-033, PKG-039
node -e 'const p=require("./packages/bc-types/package.json"); if (p.dependencies||p.peerDependencies) process.exit(1)'
grep -q "ui-uri-types.json" packages/bc-types/package.json
grep -q -- "--" packages/bc-theme/src/tokens.css
npm ci
npm run build
node scripts/check-bundle.mjs packages/ui/dist
node --test "packages/bc-module-kit/test/*.test.mjs"
