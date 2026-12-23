#!/bin/sh
set -e
# Proves: PKG-040, PKG-041, PKG-042, PKG-043, PKG-048, PKG-049
node -e 'const p=require("./packages/bc-module-host/package.json"); const d=Object.keys(p.dependencies||{}); if (d.join()!=="@acme/bc-module-kit"||p.peerDependencies) process.exit(1)'
npm ci
npm run build
node scripts/check-no-import.mjs packages/ui/src
node --test "packages/bc-module-kit/test/*.test.mjs"
