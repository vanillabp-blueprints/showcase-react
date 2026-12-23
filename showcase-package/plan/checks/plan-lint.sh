#!/bin/sh
# Every taken blueprint is first used in exactly one story.
failed=0

taken=$(grep -E '^\| *[a-z0-9-]+ *\| *yes[^|]*\|' plan/INDEX.md | cut -d'|' -f2 | tr -d ' ')
for blueprint in $taken; do
  count=$(grep -h '^Blueprints used first here:' plan/S*.md \
    | sed 's/^[^:]*://' | tr ',' '\n' | tr -d ' `' | grep -cx "$blueprint")
  if [ "$count" -ne 1 ]; then
    echo "plan: $blueprint is taken, but $count stories name it under 'Blueprints used first here'"
    failed=1
  fi
done

grep -q '^Read: ' plan/INDEX.md \
  || { echo "plan: plan/INDEX.md does not say which AGENTS.md files were read"; failed=1; }
grep -q '^## Structure' plan/INDEX.md \
  || { echo "plan: plan/INDEX.md has no section Structure"; failed=1; }
for story in plan/S*.md; do
  grep -q 'AGENTS.md of the organisation' "$story" \
    || { echo "plan: $story does not name the AGENTS.md of the organisation under Read first"; failed=1; }
  grep -q '^Time budget: ' "$story" \
    || { echo "plan: $story has no line 'Time budget:'"; failed=1; }
  grep -q '^Started:' "$story" \
    || { echo "plan: $story has no line 'Started:'"; failed=1; }
  files=$(awk '/^## /{inside=($0=="## Files")} inside && /^- /{n++} END{print n+0}' "$story")
  if [ "$files" -gt 8 ]; then
    echo "plan: $story lists $files files, split it as 'Small stories' says"
    failed=1
  fi
done

# A plan with a user interface builds its dev shell in story 1.
# A taken frontend entry, also one taken as a pattern, means the plan has one.
if echo "$taken" | grep -q -- '-frontend$'; then
  grep -qi 'dev shell' plan/S01.md \
    || { echo "plan: the plan has a user interface, but plan/S01.md does not name the dev shell"; failed=1; }
fi

exit $failed
