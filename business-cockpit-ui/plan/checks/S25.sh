#!/bin/sh
set -e
npx playwright test --grep "ACT-016|ACT-017"
