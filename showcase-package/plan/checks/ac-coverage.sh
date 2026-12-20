#!/bin/sh
# Every acceptance criterion AC-01..AC-52 of the requirement has an automated test whose name or
# display name contains the id. Prints the mapping (id, test class or file) when asked with `list`.
set -e
names() {
  grep -rnE --include=*.java --include=*.ts --exclude-dir=node_modules --exclude-dir=target --exclude-dir=dist \
    '@DisplayName\(|@ParameterizedTest\(|@RepeatedTest\(|^\s*(it|test|describe)(\.each|\.skip)?\b.*\(|void [a-zA-Z0-9_]*(AC|ac)[_-]?[0-9]{2}' \
    loan-approval loan-maintenance application simulator external-systems 2>/dev/null \
    | grep -E '/src/test/|/test/|\.(test|spec)\.ts' || true
}
all=$(names)
missing=""
for n in $(seq -w 1 52); do
  id="AC-$n"
  hits=$(echo "$all" | grep -E "(AC-$n|[aA][cC]_?$n)([^0-9]|$)" | cut -d: -f1 | sort -u || true)
  if [ -z "$hits" ]; then
    missing="$missing $id"
  elif [ "$1" = "list" ]; then
    echo "$id $(echo $hits | sed 's#[^ ]*/##g' | tr ' ' ',')"
  fi
done
if [ -n "$missing" ]; then
  echo "ac-coverage: no automated test names:$missing"
  exit 1
fi
[ "$1" = "list" ] || echo "ac-coverage: AC-01..AC-52 all have a test"
