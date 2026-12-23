#!/bin/sh
set -e
npx playwright test --grep "EXT-057|EXT-059|EXT-061"
