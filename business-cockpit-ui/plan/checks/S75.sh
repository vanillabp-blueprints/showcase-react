#!/bin/sh
set -e
# Proves: PKG-061, BE-018, BE-019, BE-038
grep -q "publish:snapshot" README.md
grep -q "trusted-proxies" ../business-cockpit-backend/README.md
grep -q "visitor" ../business-cockpit-backend/README.md
! grep -q "forward-headers-strategy" ../business-cockpit-backend/application/src/main/resources/config/application.yaml
grep -rq "EXT-058" e2e/running-cockpit/
