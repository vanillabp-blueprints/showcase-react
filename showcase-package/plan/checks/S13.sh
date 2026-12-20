#!/bin/sh
set -e
sh plan/checks/structure.sh
test -n "$(find . -name 'MissingDocumentsIT.java' -not -path '*/target/*' | head -1)"
mvn -B -ntp verify -Pcamunda7
for ui in loan-approval/ui loan-maintenance/ui; do test -f "$ui/package.json" && (cd "$ui" && npm test --silent --if-present); done
