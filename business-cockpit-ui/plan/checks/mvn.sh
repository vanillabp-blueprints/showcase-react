#!/bin/sh
# Runs Maven for the checks of the plan: the mvn on the PATH, or the one the variable MVN names.
# The build needs Maven 3.9, and an error deep in the build would not say so. So this script asks
# for the version first.
#
# Maven itself reads more options from the variable MAVEN_ARGS, for example another local
# repository: MAVEN_ARGS="-Dmaven.repo.local=/path/to/repository".
set -e
mvn="${MVN:-mvn}"
if ! command -v "$mvn" >/dev/null; then
  echo "There is no '$mvn'. Install Maven 3.9, or name it: MVN=/path/to/maven-3.9/bin/mvn" >&2
  exit 1
fi
version="$("$mvn" --version | grep -o 'Apache Maven [0-9.]*' | head -1)"
case "$version" in
  "Apache Maven 3.9."*) ;;
  *)
    echo "The build needs Maven 3.9, but '$mvn' is ${version:-no Maven}. Name another one: MVN=/path/to/maven-3.9/bin/mvn" >&2
    exit 1
    ;;
esac
exec "$mvn" -B "$@"
