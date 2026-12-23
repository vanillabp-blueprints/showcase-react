#!/bin/sh
set -e
# Proves: PKG-055, PKG-047, PKG-046, PKG-066, PKG-067, PKG-014
test ! -f pom.xml && test ! -f build.gradle.kts && test ! -f settings.gradle.kts
grep -q "^@acme:registry=http://localhost:4873/" .npmrc
grep -q '">=0.1.0-SNAPSHOT <0.1.1"' packages/bc-module-kit/package.json
grep -rq "VITE_GUI_API_BASE_PATH" packages/ui/src
npm ci
node --test "scripts/test/*.test.mjs"
