# Findings against the skill business-cockpit-creator

Each finding is a fault of the skill text found while the skill generated this cockpit. The skill was fixed in the same run and the part generated again.

## F-1 No way to write two folders of one Git repository into the interview

Where: `references/interview.md`, sections "How the interview runs" and "Every answer is saved at once"; `references/working-in-stories.md`, section "Working on one story", step 9
Found while: writing the head of `INTERVIEW.md` for a UI folder and a backend folder that share one Git repository, as the user decided
The problem: the text proposes two Git repositories, and its template knows only the line "a Git repository of its own". It did not say that two folders side by side in one Git repository work too, or how the head records it. Step 9 asks for two commits with the same message, which makes no sense with one repository.
The fix: `interview.md` now says that two folders of one Git repository work, because the check scripts only need the folders side by side, and shows the line for the head. Step 9 now says that with one shared Git repository a story makes one commit with both folders.

## F-2 A wish for cells drawn by a module was lost after the interview

Where: `references/interview.md`, section "Extension points", row `Q-CELL-RENDERING`
Found while: writing the section `Q-CELL-RENDERING` of `INTERVIEW.md`, where the user had asked for the feature
The problem: the section must say `Answer: no` and "Not asked", and the wish is named at the hand-over. But nothing kept the wish in a file, so the agent of the hand-over, in a later session, could not know it.
The fix: the row now says to write the wish into the section as a line `Wish for later:`.

## F-3 Interview answers without an item of the reference got no `CUST-` item

Where: `SKILL.md`, section "Phase 2: generate", step 3
Found while: writing `CHECKLIST.md` with a dark mode and a switch of the look in the menu (`Q-THEME`)
The problem: `Q-THEME` asks for a dark mode, and `behaviour.md` describes the key `bc:theme` of a switch in the menu, but no item of `reference-1.0.0.md` proves either. Step 3 speaks only of "wishes of the customer that the reference does not cover", so an agent could take a choice the skill itself offers as covered, write no item, and nothing tests it. The same holds for old paths beyond the two of `TF-014`.
The fix: step 3 now says that an interview answer which no item of the reference proves also gets a `CUST-` item, with the dark mode, the switch in the menu and more old paths than `TF-014` as examples.

## F-4 The loop of "Every checklist item has a passing test" passed for ids without a test

Where: `references/working-in-stories.md`, section "Templates", the check of the story "Every checklist item has a passing test"
Found while: writing the check script of that story
The problem: the text said to add the folder `plan/checks/` to the `grep -r` of the loop for ids that only a build or the backend proves. But every check script names the ids of its story in its Playwright filter (`--grep "TL-001|..."`), so with the whole folder in the search the loop passes for every id, also for one that no test names.
The fix: such ids are named in one line `# Proves: ...` of their check script, and the loop searches `e2e/` and only these lines (`grep -q "^# Proves:.*$id" plan/checks/*.sh`). The text now says why the whole folder must not be searched.

## F-5 NAV-002 said my tasks are only the tasks assigned to the user

Where: `references/reference-1.0.0.md`, section "NAV: screens, header and menu", item `NAV-002`
Found while: writing `CHECKLIST.md` and the story of the task list
The problem: `NAV-002` said "`/my-tasks` shows the user tasks where the user is the assignee". `behaviour.md` ("The screens"), `interview.md` (`Q-SCREENS`) and `NAV-037` say the user's own tasks are those assigned to the user or naming the user as a candidate, from the base path `/gui/api/v1/current-user`. A test written from `NAV-002` would prove the wrong list.
The fix: `NAV-002` now says "assigned to the user or naming them as a candidate". The meaning the rest of the skill gives stays, so the id stays.
