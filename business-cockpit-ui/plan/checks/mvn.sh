#!/bin/sh
# Runs Maven 3.9 for the checks of the plan. Maven 3.10 breaks the build, so the checks never take
# the mvn on the PATH. Other builds run on the same machine, so the call waits for the shared lock.
# The local repository of the worktree reads what it lacks from the shared one, so parallel builds
# never see each other's snapshots.
set -e
mvn="${MVN:-/home/vscode/apache-maven-3.9.16/bin/mvn}"
worktree="$(cd "$(dirname "$0")/../../.." && pwd)"
exec flock /tmp/claude-1000/maven.lock "$mvn" -B \
  -Dmaven.repo.local="$worktree/.m2-local" \
  -Dmaven.repo.local.tail="$HOME/.m2/repository" \
  "$@"
