#!/bin/sh
set -e
sh plan/checks/structure.sh
test -n "$(find . -name 'StartsAndRegistersIT.java' -not -path '*/target/*' | head -1)"
mvn -B -ntp verify -Pcamunda7
