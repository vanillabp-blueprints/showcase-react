#!/bin/sh
set -e
npx playwright test --grep "DS-016|DS-017|DS-018|DS-020|DS-021"
npm run test -w e2e/compare -- --grep "DS-019"
