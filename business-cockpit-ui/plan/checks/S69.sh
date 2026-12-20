#!/bin/sh
set -e
npx playwright test --grep "DS-005|DS-006|DS-027|DS-007|DS-008|DS-009"
