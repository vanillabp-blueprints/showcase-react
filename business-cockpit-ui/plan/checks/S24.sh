#!/bin/sh
set -e
npx playwright test --grep "ACT-008|ACT-009|ACT-010|ACT-012|ACT-013|ACT-015"
