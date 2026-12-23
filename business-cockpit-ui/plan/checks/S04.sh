#!/bin/sh
set -e
npx playwright test --grep "PKG-071"
