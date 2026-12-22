#!/bin/sh
set -e
# Proves: SRCH-029, with the unit tests of packages/ui/src/lists/window that Vitest runs below
npx vitest run --root packages/ui src/lists/window
npx playwright test --grep "SRCH-029|SRCH-030|SRCH-031|SRCH-032"
