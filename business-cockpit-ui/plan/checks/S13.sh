#!/bin/sh
set -e
npx playwright test --grep "NAV-029|NAV-031|NAV-038|NAV-032|NAV-034|I18N-001"
