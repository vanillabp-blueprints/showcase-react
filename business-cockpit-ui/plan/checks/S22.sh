#!/bin/sh
set -e
npx playwright test --grep "TL-029|TL-011|TL-030|TL-014|TL-017|TL-025"
