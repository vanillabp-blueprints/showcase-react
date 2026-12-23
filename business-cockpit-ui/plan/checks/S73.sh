#!/bin/sh
set -e
node scripts/build-conformance.mjs
test -f dist/conformance/cockpit.test.js
npx playwright test --grep "EXT-040"
