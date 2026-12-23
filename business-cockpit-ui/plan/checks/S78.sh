#!/bin/sh
set -e
test -f plan/RESULT.md
test "$(grep -c "^- " plan/RESULT.md)" -ge 13
! grep -q "failed" plan/RESULT.md
test ! -f plan/QUESTIONS-DRAFT.md
