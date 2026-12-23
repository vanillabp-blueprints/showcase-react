#!/bin/sh
set -e
npx playwright test --grep "NAV-035|NAV-036"
