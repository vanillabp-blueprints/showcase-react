# Answers of the user from the earlier run of the skill

These are the answers the user gave to the open questions when the same skill generated the Vue
example cockpit. They hold for this cockpit too and are taken as given, so they are not asked again.
Where an answer names Vue, read it for the framework this cockpit uses (React).

## Decisions of the user on the open questions (2026-11-27)

General rule from now on: an interview answer is final and is never asked again. `com.acme` and
`@acme` are the chosen values, not placeholders. Before writing a new question, look it up in the
public sources (GUI API `apis/official-gui-api/openapi/v1.yaml`, BPMS API
`apis/bpms-api/openapi/v1_1.yaml`, dev shell simulator API
`apis/dev-shell-simulator-api/openapi/dev-shell-simulator-api.yaml`, module kit README, blueprints,
business-cockpit wiki; all in the GitHub repository `vanillabp/business-cockpit`). Only a decision
these sources leave open, and that needs project knowledge, may become a question, and it names what
was checked.

## GUI API and the clients

- **Q-DRAFT-BASE-PATH**: Build time, as the default says: `VITE_GUI_API_BASE_PATH`, default
  `/gui/api/v1`. Never read it at run time. Closed.
- **Q-DRAFT-MY-TASKS-BASE-PATH**: The default is right. My tasks, both rows and count, uses the base
  path `/gui/api/v1/current-user` (`POST .../current-user/usertask` and
  `.../current-user/usertask/count`). Never use `/gui/api/v1` with a filter on `assignee.id`:
  `current-user` returns the user's own tasks, meaning assigned to the user OR the user is a named
  candidate, which an assignee filter would miss. Closed.

## Local services and test users

- **Q-DRAFT-KEYCLOAK-VERSION**: Pin the newest release tag of the image. Never `latest` or nightly.
  Check it once more and keep docker-compose.yaml and the login test the same. Closed.
- **Q-DRAFT-TEST-USER-VISITOR**: Keep `visitor`/`visitor` with no group. One test user without any
  group is required. Closed.
- **Q-DRAFT-DEV-SHELL-USER**: This is specified in the dev shell simulator API spec. Choose a user
  with `POST /dev-shell/user/{userId}`; the id `---` signs out. Make the TypeScript simulator follow
  the spec exactly and drop the PUT variant. Closed.
- **Q-DRAFT-SIMULATOR-USERS**: The TypeScript simulator and `keycloak/realm.json` must offer the
  same users and groups. They include the user without a group and the users that the blueprint
  applications name in their `docker/dev-shell-simulator.yaml`. Align both. Closed.
- **Q-DRAFT-LOAN-OFFICER-USER**: Keep `officer`/`officer` in `LOAN_OFFICERS`. It comes from the
  blueprint's `docker/dev-shell-simulator.yaml`, so it is part of the shared test users. Closed.

## Simulator (from the gap note)

The fix in the simulator was right. Rule from now on: the TypeScript simulator checks the BPMS API
exactly like the real one, against `v1_1.yaml`. It keys a user task by `userTaskId`, uses `id` as the
event id, and answers 400 without `userTaskId`, `id` or `title`. It answers every path the UI, the
host, the test modules and the blueprints call, `GET /workflow-module/{id}` included. Add a contract
test that sends one valid and one invalid request per BPMS operation.

## Lists, settings and theme

- **Q-DRAFT-PRIMARY-FILTER-PER-LIST**: Once per list, as the default says. Name the keys
  `bc:<list>:primaryFilter`, e.g. `bc:all-tasks:primaryFilter` and `bc:my-tasks:primaryFilter`.
  Closed.
- **Q-DRAFT-THEME-SETTING**: `bc:theme` with `system` / `light` / `dark`, kept as a user setting, as
  the default says. Closed.
- **Q-DRAFT-THEME-ROW-TOKENS**: Keep our own values for green, amber, red and grey, light and dark,
  as defined now. Closed.

## Module kit and test modules

- **Q-DRAFT-KIT-FROM-VANILLABP**: No copying. The kit is written from the description in the skill
  (types and contract) and has to meet the conformance test of `@vanillabp/bc-module-kit`. Rewrite
  the files that were taken over in your own words and remove the copied VanillaBP NOTICE parts that
  no longer apply. Closed.
- **Q-DRAFT-ANGULAR-NEWEST**: Both are right. The cockpit and the dev shells stay on the interview's
  framework release (Angular 20). The test modules take the newest release (22.x) side by side, each
  in its own workspace. Closed.
- **Angular 22 for the dev shell** (2026-12-23): The Angular dev shell moves from Angular 20 to 22, in
  place of the first half of `Q-DRAFT-ANGULAR-NEWEST`. The build tools of Angular 20 pin old packages
  which the workspace had to override across major versions. And Angular 20 and 21 write the styles
  of a component into the head of the page, not into the shadow root of the part. So the peer range
  is `^22.0.0`. The test module and the dev shell now share one Angular.

## Dev shells

- **Q-DRAFT-DEV-SHELL-REPORT-IN-PROCESS**: Tests set up their data only over HTTP through the BPMS
  API of the simulator (`/bpms/api/v1_1`, reporting user tasks and workflows included), never in
  process. Add the reporting operations to the simulator, checked as described above. Closed.
- **Q-DRAFT-DEV-SHELL-VUE-NO-SFC**: A dev shell package ships built JavaScript and no `.vue` files.
  Inside the package, SFCs or render functions are both fine, so keep what you have. Closed.
- **Q-DRAFT-DEV-SHELL-ACTIONS**: The default is right: toast and resolve, and `UNKNOWN_ACTION` for
  anything else. Closed.
- **Q-DRAFT-ANGULAR-DEV-SERVER**: Use `ng serve` of the Angular CLI (it has component HMR), not a
  Vite plugin. Replace `@analogjs/vite-plugin-angular`. Closed.
- **Q-DRAFT-DEV-SHELL-OVERLAYS-REACT-ANGULAR**: Keep plain elements and the native `<dialog>`, styled
  with the theme tokens. Closed.

## Hand-over and release

- **Q-DRAFT-PLACEHOLDERS**: Not a question. `com.acme` and `@acme` were the interview answers and
  stay. Remove the entry and the placeholder list from HANDOVER.md. Closed.
- **Q-DRAFT-COCKPIT-VERSION**: Not a question. It stays a snapshot until 1.0.0 is released; moving to
  the release is an offered next step in HANDOVER.md. Closed.
- **Q-DRAFT-MAVEN-NPM-REPOSITORIES**: Answered by the interview (`Q-MAVEN-REPOSITORY`,
  `Q-NPM-SCOPE`); with no company registry named, local only is right. Remove the entry. Closed.
- **Q-DRAFT-CELL-RENDERING**: Not a question. It is a wish the skill does not generate yet, so name
  it once under "what could come next" in HANDOVER.md. Remove the entry. Closed.
- **Q-DRAFT-BLUEPRINT-SNAPSHOTS**: Yes, as the default says. That is how "done" is defined until
  releases exist. Not a question. Closed.

After applying these, `plan/QUESTIONS.md` is empty, apart from anything new that passes the rule
above.
