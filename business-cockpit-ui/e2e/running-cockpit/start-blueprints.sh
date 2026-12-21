#!/bin/sh
# Builds and starts the Business Cockpit blueprint applications against a running cockpit backend,
# for the test EXT-058 in blueprints.spec.ts.
#
#   sh e2e/running-cockpit/start-blueprints.sh build          clones and builds the three applications
#   sh e2e/running-cockpit/start-blueprints.sh start <name>   starts one of them on port 8081
#   sh e2e/running-cockpit/start-blueprints.sh stop           stops the one that runs
#
# <name> is user-task, workflow-details or header-extension. All three have the workflow module id
# loan-approval, and a cockpit keeps one address per module id. So only one of them runs at a
# time, and the test starts them one after the other.
#
# The blueprints are built against the releases of VanillaBP and of the Business Cockpit from Maven
# Central. Their workflow modules and UI jars are snapshots, so this script installs them into the
# local Maven repository of the worktree first, as the README of each application says.
#
# BC_COCKPIT_URL is the address of the cockpit backend, http://localhost:8080 by default. The
# applications report with the BPMS API user of the profile local of the backend.
set -e
# cd prints the folder when CDPATH is set, and the captured path would then hold it twice.
unset CDPATH

ui="$(cd "$(dirname "$0")/../.." && pwd)"
mvn="sh $ui/plan/checks/mvn.sh"
blueprints="${BC_BLUEPRINTS_FOLDER:-$ui/.blueprints}"
cockpit="${BC_COCKPIT_URL:-http://localhost:8080}"
port=8081
pidFile="$blueprints/running-application.pid"
logFile="$blueprints/running-application.log"

cloneTheBlueprints() {
  if [ ! -d "$blueprints/blueprints" ]; then
    mkdir -p "$blueprints"
    git clone --quiet --depth 1 https://github.com/vanillabp-blueprints/blueprints.git "$blueprints/blueprints"
  fi
}

# The workflow module, the UI jar of its React frontend, then the application which takes both.
buildOne() {
  name="$1"
  folder="$blueprints/blueprints/blueprints-cockpit"
  (cd "$folder/cockpit-$name-backend/springboot" && $mvn -q install -DskipTests)
  (
    cd "$folder/cockpit-$name-frontend/react"
    npm ci --no-audit --no-fund
    npm run fetch:openapi
    npm run generate:client
    npm run write:bc-build
    npm run build:micro-frontends
    npm run check:entries
    npm run build:jar
    jar="$(ls dist/*.jar)"
    $mvn -q install:install-file -Dfile="$jar" -DpomFile="${jar%.jar}.pom"
  )
  (cd "$folder/cockpit-$name-application/springboot" && $mvn -q package -DskipTests)
}

startOne() {
  name="$1"
  jar="$(ls "$blueprints/blueprints/blueprints-cockpit/cockpit-$name-application/springboot/target/cockpit-$name-application-"*.jar | head -1)"
  if [ -f "$pidFile" ] && kill -0 "$(cat "$pidFile")" 2>/dev/null; then
    echo "An application runs already. Stop it first: sh $0 stop" >&2
    exit 1
  fi
  java -jar "$jar" \
    --server.port=$port \
    --vanillabp.cockpit.rest.base-url="$cockpit" \
    --vanillabp.cockpit.rest.authentication.username=local \
    --vanillabp.cockpit.rest.authentication.password=local \
    --vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://localhost:$port/loan-approval \
    --loan-approval.cockpit.base-url="$cockpit" \
    > "$logFile" 2>&1 &
  echo $! > "$pidFile"
  timeout 180 sh -c "until curl -s -o /dev/null http://localhost:$port/loan-approval/bc-manifest.json; do sleep 2; done" || {
    echo "cockpit-$name-application did not start, see $logFile" >&2
    exit 1
  }
  echo "cockpit-$name-application runs on port $port, its log is $logFile"
}

stopTheRunningOne() {
  if [ -f "$pidFile" ]; then
    kill "$(cat "$pidFile")" 2>/dev/null || true
    rm -f "$pidFile"
  fi
}

case "$1" in
  build)
    cloneTheBlueprints
    for name in user-task workflow-details header-extension; do
      buildOne "$name"
    done
    ;;
  start)
    startOne "$2"
    ;;
  stop)
    stopTheRunningOne
    ;;
  *)
    echo "usage: sh $0 build | start <user-task|workflow-details|header-extension> | stop" >&2
    exit 2
    ;;
esac
