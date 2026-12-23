#!/bin/sh
set -e
npx playwright test --grep "DS-010|DS-011|DS-012|DS-013|DS-014|DS-015"
