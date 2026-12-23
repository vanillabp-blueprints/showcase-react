#!/bin/sh
set -e
npx playwright test --grep "WL-013|WL-014|TF-024"
