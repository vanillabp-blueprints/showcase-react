# Questions

## Screens

### ASK-001 Which screen is the start page when there is no dashboard?

Story: S12
Date: 2026-12-20
Default taken: `/` opens My tasks (`/my-tasks`), and the title in the header links there.
Why this default: My tasks is the work waiting for the user, and the start page is one constant to
change later. The interview should ask it with `Q-SCREENS`.
Checked: behaviour.md ("The screens", "The header and the menu") and interview.md of the skill;
INTERVIEW.md; plan/DECISIONS.md; the wiki page Building a custom Business Cockpit.
Answer: open

## Dev shells

### ASK-002 Do the overlays of the dev shells come from their design library or are they native?

Story: S69
Date: 2026-12-21
Default taken: Toasts and dialogs come from the library of each dev shell: MUI in React, Vuetify in
Vue, Angular Material in Angular.
Why this default: The decision `Q-DRAFT-DEV-SHELL-OVERLAYS-REACT-ANGULAR` says plain elements and the
native `<dialog>`. It was taken before the interview answered `Q-DEV-SHELL-DESIGN-LIBRARIES`, and
the checklist line `DS-027` asks for components of the library. The newer answer wins until the
decision is taken again.
Checked: dev-shell.md and project.md ("The dev shell libraries") of the skill; INTERVIEW.md;
plan/DECISIONS.md; CHECKLIST.md.
Answer: the toasts and dialogs of the library stay. The interview answer
`Q-DEV-SHELL-DESIGN-LIBRARIES` and the checklist line `DS-027` win over the older decision
`Q-DRAFT-DEV-SHELL-OVERLAYS-REACT-ANGULAR` about plain elements and the native `<dialog>`, because
that decision was taken before the interview had this question (2026-12-21).
