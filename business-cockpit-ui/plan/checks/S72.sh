#!/bin/sh
set -e
npx playwright test --grep "DS-022|DS-023|DS-024|DS-025|DS-026"
