#!/bin/sh
set -e
npx vitest run --root packages/ui src/lists/window
npx playwright test --grep "SRCH-029|SRCH-030|SRCH-031|SRCH-032"
