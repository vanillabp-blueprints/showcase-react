#!/bin/sh
# The layout of plan/INDEX.md, section "Structure". A green build does not prove it.
set -e
fail() { echo "structure: $1"; exit 1; }

for module in \
    application \
    loan-approval/gui-api/client loan-approval/gui-api/server loan-approval/workflow-module loan-approval/test-driver \
    loan-maintenance/gui-api/client loan-maintenance/gui-api/server loan-maintenance/workflow-module loan-maintenance/test-driver \
    external-systems/core-banking/port external-systems/core-banking/core-banking-api/client external-systems/core-banking/core-banking-api/server external-systems/core-banking/core-banking-adapter \
    external-systems/credit-rating/port external-systems/credit-rating/credit-agency-api/client external-systems/credit-rating/credit-agency-api/server external-systems/credit-rating/credit-agency-adapter \
    external-systems/partner-offer/port external-systems/partner-offer/partner-bank-api/client external-systems/partner-offer/partner-bank-api/server external-systems/partner-offer/partner-bank-adapter \
    external-systems/e-signature/port external-systems/e-signature/e-signature-api/client external-systems/e-signature/e-signature-api/server external-systems/e-signature/e-signature-adapter \
    external-systems/correspondence/port external-systems/correspondence/correspondence-api/client external-systems/correspondence/correspondence-api/server external-systems/correspondence/correspondence-adapter \
    external-systems/interest-rates/treasury-api/client external-systems/interest-rates/treasury-api/server \
    simulator/api/client simulator/api/server simulator/application; do
  test -f "$module/pom.xml" || fail "the module $module is missing"
done

# A workflow module knows ports only: no adapter and no generated client of a system.
for wm in loan-approval/workflow-module loan-maintenance/workflow-module; do
  ! grep -rnE 'import [a-z0-9_.]+\.(adapter|[a-z]+api\.client)\.' "$wm/src/main" --include=*.java \
    || fail "$wm uses an adapter or a generated client"
done

# Nobody writes a REST client by hand.
hand_written() {
  grep -rlE "$1" --include=*.java --exclude-dir=target application loan-approval loan-maintenance external-systems simulator \
    | xargs -r grep -LE '@[a-z.]*Generated\(value = "org\.openapitools\.codegen'
}
clients=$( { hand_written 'RestTemplate|WebClient|@[A-Za-z]*Exchange\b'; hand_written '\.uri\(' | xargs -r grep -lw 'RestClient'; } || true)
test -z "$clients" || fail "a REST client is written by hand: $(echo $clients)"

# The application, not a workflow module, pulls in the adapters.
for a in core-banking credit-agency partner-bank e-signature correspondence; do
  grep -q "<artifactId>$a-adapter</artifactId>" application/pom.xml || fail "the application does not depend on $a-adapter"
done

# Every UI project has a dev shell and an npm script which starts it.
for ui in loan-approval/ui loan-maintenance/ui; do
  test -f "$ui/package.json" || fail "the user interface $ui is missing"
  grep -qE '"(start|dev)" *:' "$ui/package.json" || fail "$ui has no npm script start or dev for its dev shell"
done
