#!/bin/sh
set -e
# Proves: PKG-008, PKG-052, PKG-063, PKG-064 (with the checks below)
grep -q "^Reference: 1.0.0" INTERVIEW.md && grep -q "^Reference: 1.0.0" CHECKLIST.md
test "$(grep -c "^## Q-" INTERVIEW.md)" -ge 73
grep -q "CUST-001" CHECKLIST.md
grep -q '"dev"' package.json && grep -q "127.0.0.1" packages/ui/vite.config.ts
npx playwright test --grep "PKG-054|PKG-070"
