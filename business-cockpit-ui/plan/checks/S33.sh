#!/bin/sh
set -e
npx playwright test --grep "TL-019|TL-031|ACT-018"
