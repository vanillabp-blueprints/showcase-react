#!/bin/sh
set -e
npx playwright test --grep "ACT-001|ACT-003|ACT-004|ACT-005|ACT-006|ACT-007"
