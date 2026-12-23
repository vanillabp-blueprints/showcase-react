#!/bin/sh
set -e
npx playwright test --grep "I18N-002|I18N-004|I18N-005|I18N-006"
