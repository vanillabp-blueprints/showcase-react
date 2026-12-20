#!/bin/sh
set -e
sh plan/checks/structure.sh
sh plan/checks/plan-lint.sh
sh plan/checks/ac-coverage.sh
python3 -I plan/checks/bpmn-elements.py > /dev/null
test -n "$(find . -name 'EndToEndIT.java' -not -path '*/target/*' | head -1)"
test -f README.md
test -s plan/QUESTIONS.md
mvn -B -ntp verify -Pcamunda7
for ui in loan-approval/ui loan-maintenance/ui; do test -f "$ui/package.json" && (cd "$ui" && npm test --silent --if-present); done
