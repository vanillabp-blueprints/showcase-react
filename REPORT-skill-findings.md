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


## F-6 The generator of the client breaks with TypeScript 7, and the skill names no TypeScript version

Where: `references/gui-api.md`, section "Generating the client"
Found while: generating the GUI API client and the types of the types library with `@hey-api/openapi-ts` 0.99.0
The problem: the text pins the generator but says nothing about the package `typescript`. The newest TypeScript is 7, which has no compiler API in JavaScript any more. The generator imports it and stops with `Cannot read properties of undefined (reading 'AnyKeyword')`, although its peer range allows 7. A stale copy of 7 at the root of `node_modules` breaks it too, even when the workspaces pin 6.
The fix: one paragraph that says to pin `typescript` to 6.0 in every workspace that runs the generator, and to check the copy at the root of `node_modules`.

## F-7 The skill does not say where the simulator gets `v1_1.yaml` of the BPMS API

Where: `references/project.md`, section "The simulator of the UI repository"
Found while: writing the simulator that checks the BPMS API against `v1_1.yaml`
The problem: the text says the simulator checks each request against `apis/bpms-api/openapi/v1_1.yaml` at `Q-COCKPIT-VERSION`, and that the OpenAPI files come out of released jars. But no released jar holds `v1_1.yaml`: the artifact `bpms-api` ends at 0.4.5 on Maven Central, and in 1.0.0 `bpms-api-server` and `bpms-api-client` carry no YAML. `fetch-openapi.mjs` loads only the two GUI API files.
The fix: two sentences that say `fetch-openapi.mjs` loads `v1_1.yaml` as the raw file at the release tag, and sends no token there.

## F-8 The skill does not say which address the browser of an end-to-end test opens

Where: `references/project.md`, section "The simulator of the UI repository"
Found while: writing the Playwright config with the simulator and the dev server
The problem: the dev server "forwards nothing itself", and the user interface calls the GUI API on its own origin. The text does not say how the browser of a test reaches both the user interface and the simulator on one origin. Without it, a generator sets the base path to another origin and needs CORS, or adds a proxy to the dev server that the skill forbids.
The fix: a paragraph that says the test opens the simulator, which answers its own paths and passes every other path to the dev server, like the backend in its profile `ui-dev-server`.

## F-9 The blueprints name the same test user with other groups, and the skill does not say what to do

Where: `references/project.md`, section "The simulator of the UI repository", and `references/backend.md`, section "The docker-compose.yaml"
Found while: writing the shared test users of the simulator from the `docker/dev-shell-simulator.yaml` files of the blueprints
The problem: the text says to take the users "with the ids and groups" of each application. But the three applications all name `jane`, with the groups `LOAN_OFFICERS`, `RISK_ASSESSMENT` and `LOAN_APPROVAL`. One simulator and one realm cannot follow all three files as they are.
The fix: one sentence in each page: a user id that several applications name gets the groups of all of them, because all blueprints report to the one cockpit.

## F-10 BE-025 names the deprecated OIDC starter

Where: `references/reference-1.0.0.md`, item `BE-025`
Found while: writing `application/pom.xml` of the backend
The problem: `BE-025` asked for `spring-boot-starter-oauth2-client`. `backend.md`, section "The application", says that name is deprecated with the Spring Boot 4 of the cockpit and asks for `spring-boot-starter-security-oauth2-client`. The plan copied the old name into its story.
The fix: `BE-025` now names `spring-boot-starter-security-oauth2-client`.

## F-11 The Verdaccio configuration lets everybody unpublish

Where: `references/backend.md`, section "The local npm registry"
Found while: writing `verdaccio/config.yaml` of the backend
The problem: The text said "There is no `unpublish`", and `BE-035` asks that nobody may unpublish. But the configuration it shows has no line `unpublish`, and Verdaccio then takes the rule of `publish`. A test with `npm unpublish --force` removed a published version.
The fix: The configuration has `unpublish: nobody` for the own scope, and the bullet explains why.

## F-12 Verdaccio 7 refuses the token of the UI repository

Where: `references/backend.md`, section "The local npm registry"
Found while: pinning the Verdaccio image to the newest release
The problem: The text says to pin the image and let Renovate keep it current. The newest release, 7.2.0, answers `npm publish` with the token `local-only` of `project.md` with 401. 6.11.5 takes it.
The fix: The text keeps the image within the major version 6 and says why.

## F-13 The BPMS API chain before the login leaves the GUI API open

Where: `references/backend.md`, section "The BPMS API"
Found while: writing the security chains of the backend slice
The problem: The slice `backend` builds the BPMS API chain and the actuator chain (`BE-006`, `BE-037`), and the GUI chain comes only with the slice `login`. With any chain in the context, Spring Boot's default chain backs off, so every path no chain takes, the GUI API included, is open until the login story. The library says so in its start log. `BE-006` also asks for a start log without a missing chain, which cannot hold without a GUI chain. And the application of the backend slice does not start at all without the bean `userDetailsProvider`, a `UserDirectoryService` and the two mappers (`BE-011`), which the plan puts into the login slice.
The fix: "The BPMS API" says that the story of this chain writes a closed `guiHttpSecurity` with `@Order(99)` that answers 401, that the login replaces it, and that the first story which starts the application writes the user beans of `BE-011` and the configuration of the library's user directory as well.



## F-14 The start test cannot run without Keycloak when the provider has an issuer-uri

Where: `references/backend.md`, section "The test that starts the application"
Found while: switching the closed GUI chain to the OIDC login (S08)
The problem: The section says the start test needs no Keycloak. "Logging out at the provider" says to configure the provider with `issuer-uri`. Spring Boot reads the discovery document of the issuer while the application starts, so every test that starts the application without a Keycloak fails. An empty `issuer-uri` does not help: Spring Boot still calls `fromIssuerLocation("")`.
The fix: The section now says to point the registration at a second provider with fixed endpoints in such a test, lists the six keys, says that `application.yaml` must then name the grant type and the redirect address of the registration, and says to keep the keys in one helper class of the tests.

## F-15 The realm template leaves full scope on, and Keycloak 26.8 warns at every token

Where: `references/backend.md`, section "The docker-compose.yaml"
Found while: writing `keycloak/realm.json` (S08)
The problem: The list of the realm says nothing about `fullScopeAllowed`. With the default `true`, Keycloak 26.8 logs a warning that the switch is deprecated at every token of the directory client, which is every few minutes in the log of Keycloak. Turning it off alone makes the admin API answer 403, because the token then lacks `view-users`.
The fix: The list now says to set `fullScopeAllowed` to `false` on both clients and to give the directory client its role through `clientScopeMappings` of `realm-management`.

## F-16 The skill promised 200 without a body from current-user, but its chain answers 401

Where: `references/backend.md`, section "OIDC, the default"; `references/gui-api.md`, section "Protection and login"; `references/reference-1.0.0.md`, items `AUTH-002`, `BE-005` and `BE-008`
Found while: writing the login test of the backend (S08)
The problem: The chain of the section has `.anonymous(AbstractHttpConfigurer::disable)`, copied from `container`. Without the anonymous login a request without a login has no authentication, and `GET /gui/api/v1/app/current-user` answers 401. The OpenAPI file of the release 1.0.0 and `gui-api.md` said it answers 200 without a body.
The fix: First the line went from the chain, so the backend answered as the OpenAPI file says. That was the wrong way round: the cockpit answers 401 on purpose, and the OpenAPI file is corrected after 1.0.0. So the anonymous login is off again, and every page names the 401. Only a request that logs in itself gets 200 without a body, and the user interface takes both answers as "not logged in".

## F-17 The simulator of the UI repository has no word about the login and the logout

Where: `references/project.md`, section "The simulator of the UI repository"
Found while: writing the end-to-end tests of the login, the deep link and the logout (S09, S10)
The problem: The list of what the simulator answers names the GUI API, the BPMS API, the dev shell paths, the test users and the modules, but not the login path of `Q-LOGIN`, `/logout`, or the redirect of a page without a login. The tests of `AUTH-002`, `AUTH-007`, `AUTH-009` and `AUTH-010` need all of them, so each run invents its own. Node also sends an empty answer without `Content-Length`, unlike the cockpit.
The fix: The list now has an entry for the login and the logout: a login page with one button per test user, the saved address, `/logout` back to the start page, the redirect of a page without the cookie and 401 for other requests, and `Content-Length: 0` for an answer without a body.


## F-18 The skill does not say how the generated client reaches the base path `current-user`

Where: `references/gui-api.md`, section "The endpoints"
Found while: generating the count of `My tasks` in the header toggle
The problem: the text says that `My tasks` and its count use `/gui/api/v1/current-user`, and that the base path is set once with `setConfig({ baseUrl })`. But the generated client has one base URL, the first server of the file. The text did not say how the same API class reaches a second base path, so a generator could fall back to a hand-written `fetch` or to a filter on the assignee.
The fix: one paragraph: create a second client with `createClient(createConfig({ baseUrl }))`, with the configured base path plus `/current-user` and the same interceptors, and pass it to the API class.

## F-19 A setting nobody wrote answers 404, and Chromium logs it as a console error

Where: `references/rough-edges.md` (new section "A setting nobody wrote shows as a console error"); related: `references/gui-api.md`, section "User settings"
Found while: wiring the language of the menu to the settings service
The problem: the skill says the service reads a setting the first time it is asked, and the tests expect no console errors (`PKG-054`). It did not say that the first read of a new user answers 404, and that Chromium logs every 4xx answer of a `fetch` as `Failed to load resource`. So the first setting the frame reads makes the console test fail, and the user interface cannot prevent it.
The fix: a new rough edge: the 404 is the normal answer, and a test that forbids console errors leaves out exactly that message (by its `location().url` and the 404), nothing else.

## F-20 The end-to-end tests share one simulator, but Playwright runs them in parallel

Where: `references/rough-edges.md` (new section "Tests in parallel share the one simulator")
Found while: running the whole suite after the settings service
The problem: project.md describes one simulator with data in memory and shared test users. Playwright runs test files in several workers by default. A test that changes a setting of a user, or reports a task and compares a count, then breaks another test of the same user now and then. The skill did not say to run the tests one after the other.
The fix: a new rough edge: `workers: 1` in `playwright.config.ts`, and each test starts from a known state.

## F-21 A list test cannot find its rows in the shared simulator

Where: `references/rough-edges.md`, section "Tests in parallel share the one simulator"
Found while: writing the first end-to-end tests of the task list
The problem: the section says each test starts from a known state, but names only the settings. The tasks of earlier tests stay in the simulator. A list loads one page of `Q-PAGE-SIZE` rows (20), so after some tests a new row is not on the first page, and a test that compares a count sees the rows of other tests. Nothing says how a test gets an empty list.
The fix: added a paragraph: the simulator gets a request that forgets all reported user tasks and cases, for example `DELETE /simulator-api/data`, and each test that reads a list or a count calls it first. Modules and settings stay.

## F-22 The cockpit needs `uri` to register a module, the BPMS API file does not say so

Where: `references/project.md`, section "The simulator of the UI repository"
Found while: writing the integration test of the lists in the backend, which registers a module through the BPMS API
The problem: the skill says the simulator checks each report against `v1_1.yaml` like the cockpit, and the contract test sends the smallest body the file allows. For `POST /workflow-module/{id}` the file marks only `id` as required, so the simulator took a registration without `uri`. Cockpit 1.0.0 answers it with 400 "'uri' is missing". A setup that passed against the simulator failed against the backend.
The fix: added to the paragraph that cockpit 1.0.0 also requires `uri` for a module registration, so the simulator requires it as well and the contract test checks it.



## F-23 The slice `actions` holds ACT-017, which needs the update stream of the slice `live`

Where: `references/working-in-stories.md`, section "The fixed list of slices"
Found while: generating the fourth story of the slice `actions` (ACT-016, ACT-017) of the React example
The problem: The fixed list put `ACT-017` (a suspended task gets its actions back when an update shows it was activated, without a reload) into the slice `actions`. That slice comes long before the slice `live`, which builds the update stream. So the story had to build a small update stream of its own (the simulator sends `UserTask` events, the list reads a named row again by `GET /usertask/{id}`), which the slice `live` will replace. `ACT-016` also names the header of the open task, which the slice `task-page` builds later; the text did not say where that part is proved.
The fix: Moved `ACT-017` to the end of the line `live`. Added a paragraph after the one on the slice `actions`: its stories prove `ACT-016` in the rows, the header part comes with the header in the slice `task-page`, and `ACT-017` is in the slice `live`.

## F-24 The skill does not say which fixed columns sort and filter

Where: `references/behaviour.md`, section "Fixed columns"
Found while: generating the filter per column of the task lists
The problem: `SRCH-009` and the section "Sorting" tie sorting and filtering to the flags `sortable`
and `filterable` of a module column. A fixed column has no such flags, and no section said which
fixed columns offer a sort or a filter. The checkbox of `id` and the icon of `candidateUsers` have
no room for either, and a text filter on a date column never matches, because the server stores a
date as a date.
The fix: a paragraph at the end of "Fixed columns": every fixed column sorts and filters by its
path, except `id` and `candidateUsers` (neither) and the date columns (sort only).



## F-25 The bulk data of the memory test names test modules that do not exist yet

Where: `references/behaviour.md`, section "Memory that comes back"
Found while: generating the 30,000 tasks for the memory and scrolling tests of the task list
The problem: The text said to report the 30,000 rows "for the three test modules the TypeScript simulator serves". SKILL.md, "The order of building", writes these tests in step 4, and the test modules come only in step 6, so they do not exist yet. Registering modules of these ids would make the user interface try to load their parts. SKILL.md also says "three or four" modules, the section only three.
The fix: The section now says three or four simulated modules, with the ids of the three test modules, not registered, because a task is listed without a registered module.

## F-26 The notice row of a capped list names a style nobody defines

Where: `references/behaviour.md`, section "The longest list (`Q-MAX-LIST-ENTRIES`)"
Found while: generating the notice row after the last entry of a capped task list
The problem: The text said the row "has the style of the theme for notes". No page of the skill defines such a style, neither the theme of project.md nor the interview answer `Q-THEME`, so every generator has to guess.
The fix: The row now takes the colours the component library gives an information message, with MUI and PrimeNG as examples.

## F-27 A style that changes while scrolling grows the DOM with every scroll position

Where: `references/rough-edges.md`, new section "A style that changes while scrolling adds a CSS class each time"
Found while: writing the measurement of the task list (`SRCH-031`)
The problem: The skill warns about a component library that keeps destroyed rows, but not about the more common cause in a React or Vue cockpit with CSS-in-JS: the offset of the drawn rows given to `sx` creates a new CSS class for each scroll position, and the class stays. Scrolling once through 30,000 rows took the DOM from 3,100 to 22,000 nodes. The memory test (heap only) passed; only the DOM counters of the measurement caught it.
The fix: A new section in rough-edges.md says to give values that change while scrolling to the `style` attribute.


## F-28 The VanillaBP kit exports more than the skill lists, and has the element names

Where: `references/types.md`, sections "The module kit" and "The event protocol"
Found while: writing the types library and the module kit, which must cover every export of `@vanillabp/bc-module-kit` 1.0.0 (PKG-043)
The problem: the text said the VanillaBP kit has no `elementPrefix` and `createElementNames`; 1.0.0 has both. It did not name `HOST_PROPERTIES`, `BcRequestError` or the subpath `./check` (`checkEntries`, `parseLimit`, `importsOf`, `findFrameworkCode`, `DEFAULT_LIMIT_BYTES`, `FRAMEWORK_PACKAGES`, `FRAMEWORK_MARKERS`), and it did not say which keys `ACTIONS` and `ERROR_CODES` have. A kit written from the text alone fails the comparison with the VanillaBP kit, and a module that uses `ACTIONS.USER_TASK_CLAIM` breaks.
The fix: types.md now says the VanillaBP kit has the element names, names `HOST_PROPERTIES`, `BcRequestError` with its fields, the subpath `/check` with its names, what `checkEntries` returns, the lower case framework names and the form of a scope in `FRAMEWORK_PACKAGES`, and the rule for the keys of `ACTIONS` and `ERROR_CODES`.

## F-29 The chunk pass of the Angular CLI pulls Angular into every data entry

Where: `references/module-loading.md`, section "Angular entries with the Angular CLI"
Found while: building the Angular test module with `ng build` as the section describes (Angular 22.3)
The problem: the recipe gives the options of `angular.json` only. With more than three files loaded by `import()`, the CLI runs its chunk optimisation pass (`NG_BUILD_OPTIMIZE_CHUNKS`, threshold 3 by default). It moved the helpers for object spread into the entry point `main-*.js`, and the shared chunk with the kit and the element names imports `main`, which imports every entry. So every data entry that imports the element names imported all of Angular: 107 KB, and `bc-check-entries` failed. The text never mentions this.
The fix: the section now says to run `ng build` with `NG_BUILD_OPTIMIZE_CHUNKS=false`, and why.

## F-30 Both kits ship the bin bc-check-entries

Where: `references/types.md`, section "The manifest and its check"
Found while: building the three test modules after the comparison test of the kits had installed `@vanillabp/bc-module-kit` as a dev dependency of the UI repository
The problem: both kits ship a `bin` named `bc-check-entries`. With both in one npm tree, npm linked the one of the VanillaBP kit, and the builds of the test modules ran it ("every entry is fine") instead of the cockpit's own check, which knows `Header`. Nothing failed, so the wrong check went unnoticed. The text does not warn about this, and blueprints-check.md asks for the exact version "in every package.json you write", which invites the dev dependency.
The fix: types.md now says never to install both kits into one npm tree, and that a comparison test unpacks the VanillaBP kit with `npm pack` into a folder of its own.


## F-31 The 404 of a missing manifest shows as a console error, and the skill names only the settings

Where: `references/rough-edges.md`, section "A setting nobody wrote shows as a console error"
Found while: drawing the parts of `Header` in the cockpit, which asks every module the user may see
The problem: the section says that the 404 of a settings path is the one console line a test may
leave out. A module with a web path but without `bc-manifest.json` also answers 404, which
module-loading.md calls normal, and Chromium logs it as a console error on every page once the header
asks every module. A module that one test registered and kept broke the console checks of all later
tests of other screens. The skill did not say that tests take their modules back.
The fix: added a paragraph to the section: the manifest 404 is the same case; a test that registers a
module takes it back at its end; a test that needs a module without a manifest leaves out exactly
the line of that manifest.

## F-32 For ES_MODULES the skill says the address is the manifest, but the loader reads a fixed path

Where: `references/module-loading.md`, section "Which data finds the part"
Found while: writing the test of EXT-026, a row of the ES module type with a path, the root and a
whole address as `uiUri`
The problem: the section said "`ES_MODULES`: the address is the manifest of the module", built from
`uiUri` by the rule of whole addresses and paths. The section "One registry and one loader" says the
loader reads `/wm/<id>/bc-manifest.json`, one manifest per module, and "Self-contained ES modules"
says every part comes from the origin of the cockpit. So it was open whether a row with a whole
address loads from that address, and what a second row of the same module with another `uiUri`
does. EXT-026 says "whatever the form of its address", which only fits the fixed path.
The fix: the item of `ES_MODULES` in module-loading.md, and the same sentence in gui-api.md section "What the cockpit serves", now say that the loader keeps one manifest per module and reads
`/wm/<workflowModuleId>/bc-manifest.json` whatever form `uiUri` has, and loads nothing from a whole
address.

## F-33 A constructor that throws does not make createElement throw

Where: `references/module-loading.md`, section "Ask, load, draw"
Found while: writing the test of EXT-037 for a web component whose constructor throws
The problem: the table of the section names the error "creating the element throws", and the text
of the draw step says only that the cockpit calls `document.createElement(name)`. That reads as a
`try` around the call. But for a defined custom element, the browser catches an exception of the
constructor, reports it to the page as an uncaught error, and returns an `HTMLUnknownElement`. A
host that only catches never notices, draws a dead element and shows no note.
The fix: added to the draw step that the error does not reach the caller, and that the host checks
`element instanceof customElements.get(name)` to notice it.


## F-34 A name defined by the same build was taken for one of an earlier build

Where: `references/module-loading.md`, section "Ask, load, draw"
Found while: generating the test that ten header buttons of one visual entry load the file once
The problem: The text said the loader notes the names once `whenDefined` resolved for them after it loaded a visual entry, and that a defined name the current build did not note is one of an earlier build. A visual entry defines all its web components at once, for example every button of the header, but only the names of the part that loaded it get noted. The second button was then refused with the note "the module was updated".
The fix: The text now says that a defined name that was never noted belongs to the build the loader holds now, and only a name noted for another build is one of an earlier build.

## F-35 One ask read the manifest several times, and ask and load could see two builds

Where: `references/module-loading.md`, section "Ask, load, draw"
Found while: generating the test that a failed read of the manifest is tried again at the next ask, and never more often
The problem: The text said the loader reads the manifest again before it asks a part, and tries again at the next ask after a failed read. One ask calls the loader more than once: for the data entry and for the visual entry. After a failed read each call read the manifest again, and a manifest read between the two calls could give the visual entry of another build than the answer.
The fix: The text now says that the load of the visual entry takes the manifest the ask step read and does not check it again, so one ask reads the manifest at most once and both come from the same build.


## F-36 The action workflow.getUserTasks does not say how its two flags reach the server

Where: `references/module-loading.md`, section "Actions"
Found while: generating the host's answer to `workflow.getUserTasks` (EXT-055)
The problem: The table names the arguments `activeOnly` and `limitListAccordingToCurrentUsersPermissions`, and types.md says the action calls `POST /workflow/{workflowId}/usertasks`. Neither says that the second flag is the query parameter `llatcup` and that `activeOnly` has to become the `mode` of the body. The endpoint has no field `activeOnly`, so a generator has to guess.
The fix: A paragraph below the table of actions: `limitListAccordingToCurrentUsersPermissions` is `llatcup`, and `activeOnly` is the mode `OpenTasksWithFollowUp` for `true` and `All` for `false`.

## F-37 The 404 of the registry for an unknown module is a normal console line too

Where: `references/rough-edges.md`, section "A setting nobody wrote shows as a console error"
Found while: showing the columns of the modules in the task list (COL-001 to COL-007)
The problem: The section names two 404 answers that Chromium logs and a test leaves out: a setting nobody wrote and a module without a manifest. Once a list asks the list part of the module of every row, a third one comes: module-loading.md tells the loader to ask `GET /workflow-module/{id}` for a module the registry does not know, and a module that is not registered or not visible answers 404. Most tests report rows of a module the simulator never registered, so 44 tests failed on this console line, and the skill gave no rule for it.
The fix: A paragraph that names this 404 as a normal answer, says which line a test leaves out, and asks for one helper of the tests for all normal answers.

## F-38 The assignee column names no fallback for a person without a short form

Where: `references/behaviour.md`, section "Fixed columns" (the bullet `assignee`)
Found while: drawing the `person` cells of the columns of the modules (COL-009)
The problem: A `person` column of a module shows `displayShort`, else `email`, else `id`. The fixed column `assignee` says only "the short form of the person". The generated cockpit had taken `display` as the fallback there, so one list showed the same person in two forms when the short form was missing.
The fix: The bullet `assignee` now names the same fallbacks as a `person` column.


## F-39 TF-005 says nothing for a header without information

Where: `references/reference-1.0.0.md`, item `TF-005`
Found while: writing the test of TF-005 for a cockpit whose answer to `Q-TASK-HEADER-INFO` is "nothing", the default when the page has the area `information`
The problem: TF-005 applies always, but it only describes the values of the header: their share of the width and their own ellipsis. With the answer "nothing" there is no value, so the item gave the test nothing to prove, and a generator could not tell whether the item is met or does not apply.
The fix: TF-005 now also says what holds without information: the header shows no value of the task, and it stays as high as on a list.

## F-40 The address of a task doubles the slash of its path

Where: `references/gui-api.md`, section "What the cockpit serves", and `references/module-loading.md`, section "Which data finds the part"
Found while: building the address of an `EXTERNAL` task from its `uiUri` (TF-020)
The problem: both pages said to put `/wm/<workflowModuleId>/` in front of the path. A module usually reports a path with a leading slash, such as `/bc-manifest.json`, so taken word for word the address gets two slashes, `/wm/<id>//review/7`. The text did not say how the two parts join.
The fix: both places now say that a path with a leading slash keeps only one, with the example `/review/7` and its address `/wm/<workflowModuleId>/review/7`.


## F-41 The look of the header for a state does not say how it fits a coloured bar

Where: `references/behaviour.md`, section "The header while a task is open"
Found while: generating the look of the header for the state of an open task (TF-042)
The problem: The text said the header looks "the same as its row": grey for an ended task, lighter text for a suspended one. The colours of a row are made for the background of a list. The header has a coloured bar (here yellow with dark text, often a dark colour with white text). The lighter text colour of a row is dark grey, hard to read on a dark bar, and the text did not say which text colour goes on the grey bar, nor that the look ends when the page goes away.
The fix: Added that an ended task turns the bar grey with the normal text colour, that a suspended task keeps the colour of the bar and makes the text of the bar partly opaque, and that the header gets its normal look back when the page goes away.

## F-42 The fixed list of slices puts TF-024 before the case list exists

Where: `references/working-in-stories.md`, section "The fixed list of slices"
Found while: starting the story of the task tab
The problem: The slice `task-tab` held `TF-024`, "a click on the title of a case opens its page in the same tab". The slice comes before `case-list`, so no title of a case exists yet when the story runs, and the test cannot be written. The cockpit has no other title of a case before the case list.
The fix: Moved `TF-024` to the end of the slice `case-list`, and added a sentence that says why it is there.

## F-43 The code of "back to the list" asks for every task the user holds, also an ended one

Where: `references/behaviour.md`, section "Back to the list"
Found while: generating the question before the task tab goes back to the list (TF-017)
The problem: The text says the cockpit asks only while the task is active and the user is its assignee. The code below it had `return userTask.assignee === currentUser.id;`: it did not check the end, so a completed task of the user would ask. It also compared the `assignee` of the GUI API, an object with an `id`, with a string, so it would never ask.
The fix: The code now reads `return !userTask.endedAt && userTask.assignee?.id === currentUser.id;`.


## F-44 The toast about a change by others on the case page names no persons for the name

Where: `references/behaviour.md`, section "Changes by others"
Found while: generating the toast of the case page (`WP-014`)
The problem: The toast takes the short name from "the assignee or a candidate user of the task",
and the text then says "The same holds for the open page of a case". A case has neither field, so
the text gave no source for the name on the case page.
The fix: Added that on the case page the persons are the `initiator` of the case and the persons
in its `accessibleToUsers`, of the case before and after the event.


## F-45 The acknowledge button has no place and no state

Where: `references/behaviour.md`, section "How it looks (`Q-LIVE-MODE` is `live`)"
Found while: generating the acknowledge button of the live lists (LIVE-007)
The problem: the text said only "A button acknowledges the changes". It did not say where the button stands or when it can be used, so each generated cockpit would put it somewhere else.
The fix: the button stands in the status line next to the legend, and it is active only while a row of the list has a marker.


## F-46 The host is not told to set a new language on the parts already drawn

Where: `references/module-loading.md`, section "A visual part is a web component" (the list "What a web component does")
Found while: generating the test "EXT-014 a language change reaches every visible part"
The problem: The text said a web component renders again when the host sets a property again, and named only the update stream as the reason. It did not say that the host must set the new `language` on every drawn web component, header buttons and dialogs included, when the user switches. The generated host took `language` once at creation, so every part stayed in the first language.
The fix: Added that the host sets the new `language` on every web component it has drawn and not removed, that later parts start with it, and that this needs changeable host properties and a set of drawn parts.

## F-47 The MUI Snackbar trap misses Escape and aria-hidden under a Dialog

Where: `references/rough-edges.md`, section "A MUI Snackbar closes on a click elsewhere"
Found while: generating the test "EXT-060 a toast lies above every dialog"
The problem: The section named only the reason `clickaway`. A Snackbar also closes on `escapeKeyDown`, so the Escape that closes a dialog closes a sticky toast too. And a Snackbar is drawn inside the root of the page, which an open MUI Dialog marks `aria-hidden`: the toast shows above the dialog, but a screen reader and a test by role cannot reach its close button.
The fix: Added both: close only on the reason `timeout`, and draw each Snackbar through a `Portal` into the body.


## F-48 The kind of a target in the rights overview leaves open which hierarchy counts

Where: `references/behaviour.md`, section "What it shows"
Found while: generating the rows of the overview of roles and rights
The problem: The text said a target is a "Role" if it "has an entry of its own in the hierarchy". With two modules, a group that module A gives may have its entry only in module B. The text did not say whether the table of A shows it as a role or a right, although a later paragraph says the cockpit merges the hierarchies.
The fix: The kind is "Role" if the target has an entry in the hierarchy of any module of the answer, and the sentence names the merge as the reason.

## F-49 The interval of the notifications in a test is not an ISO-8601 duration

Where: `references/backend.md`, sections "The configuration" and "The integration tests of the backend"
Found while: writing the integration test that waits for a notification mail in Mailpit
The problem: Both sections said a test sets `business-cockpit.notification.interval` to `1s`. The cockpit 1.0.0 accepts only ISO-8601 durations for keys that hold a time and ends the start with `TimeIsNoIsoDurationException`: "'business-cockpit.notification.interval' is '1s'. Write it as an ISO-8601 duration: 'PT1S'."
The fix: Both sections now say `PT1S`, and "The configuration" adds that every key of the library that holds a time takes an ISO-8601 duration only.

## F-50 The skill does not say which users get a notification mail

Where: `references/backend.md`, section "The integration tests of the backend"
Found while: writing the integration test that waits for a notification mail in Mailpit
The problem: The test logged Jane in, stored her settings and reported a task with her as a candidate, but no mail came. The cockpit 1.0.0 notifies only users with `lastLoggedIn` within `recipients-active-within` (90 days), and it writes `lastLoggedIn` only when `GET /gui/api/v1/app/current-user` answers a logged-in user (`UserLoginUpsertFilter`), not at the login. The skill said nothing about it, so a test that only logs in waits for a mail that never comes.
The fix: The bullet about the notification mail now says that the cockpit mails only recently active users, that it notes the use at `GET /gui/api/v1/app/current-user`, and that the test calls it after the login.

## F-51 The dev shell is said to have no event protocol, but it builds its host elements with defineBcElement

Where: `references/dev-shell.md`, section "Where the data comes from"
Found while: generating the three dev shell packages (React, Vue, Angular)
The problem: The section said the functions on `BcUserTask` and `BcWorkflow` call the API directly and that there is no event protocol in the dev shell, because the components are not wrapped. The section "What surrounds a part in the cockpit" says the dev shell builds the host element with `defineBcElement` of the module kit. That helper wraps the component, and the kit sends every function of a part as a request event on the host element. Both cannot hold.
The fix: The section now says that the dev shell answers the request events itself, on the host element it created, by calling the API directly, and that there is no module host in the dev shell.

## F-52 The skill does not say that a component the dev shell imports must sit in a file that defines nothing

Where: `references/dev-shell.md`, section "The entry point"
Found while: making the three test modules usable by the dev shells
The problem: The map `components-by-name` was described, but not that the components it names must come from files without side effects. The visual entries of the test modules defined their web components in the same file as the components. Importing such a file into the dev shell takes the name first, and the dev shell's own `defineBcElement` then throws. The style text the dev shell must write was not exported either.
The fix: The paragraph about the map now says that a component sits in a file of its own that exports it and defines nothing, that the visual entry imports it and calls `defineBcElement`, and that the style sits in a file of its own as well.

## F-53 The Angular dev shell cannot run the Angular test module without a bridge between two Angular versions

Where: `references/project.md`, section "The dev shell libraries"
Found while: starting the test application of the Angular dev shell with the Angular test module
The problem: The test modules take the newest Angular release (22), the Angular dev shell takes the version of `Q-MODULE-FRAMEWORKS` (20) and Angular Material 20.2, which does not accept Angular 22. The skill said nothing about how the test application of a dev shell gets a module. With the sources of the test module imported as they are, the page held two Angular copies and failed with NG0203.
The fix: A paragraph now says that each dev shell's test application runs the test module of its framework from source, and that the Angular one maps `@angular/*` to the dev shell's Angular with `paths` in its `tsconfig.json` and turns off `prebundle` of `ng serve`.

## F-54 The test modules are said to cover the extension points together, but each dev shell tries only its own module

Where: references/project.md, section "The three test modules".
Found while: writing the end-to-end test of messages between areas for the Angular dev shell.
The problem: The skill says the three test modules together cover every extension point and area.
A dev shell runs only the test module of its framework, so a feature the dev shell tests need
(messages between two areas, a dialog, a case page that asks for its user tasks) must be in each
module. The Angular test module had only pages without areas, so its dev shell could not show
sendTo and receiveMessage at all.
The fix: The section now says that each test module on its own brings what the tests of its dev
shell try, and that it may add such parts for a process of its own so the cockpit tests stay as
they are.


## F-55 Angular 20 does not write component styles into the shadow root

Where: `references/rough-edges.md`, section "Angular in a shadow root"
Found while: comparing the shadow root of an Angular part in the cockpit and in the Angular dev shell (DS-018)
The problem: The text says Angular writes the styles of a component into the shadow root that holds its host element, measured with Angular 22.2. Angular 20, the Angular of the dev shell from the interview, writes them into the `<head>` only. So the Angular part showed without its styles in the dev shell, and nothing in the skill said so.
The fix: Added a paragraph: Angular 20 does not do this; code on Angular 20 starts an application of its own for the parts, removes `document.head` from its `ɵSharedStylesHost` and adds each shadow root with `addHost`, and why the application must be its own.

## F-56 The root element of a dev shell is part of the chain

Where: `references/dev-shell.md`, section "What surrounds a part in the cockpit"
Found while: writing the chain test DS-018 for the Angular dev shell
The problem: The chain of elements is compared up to `<html>`, but the text did not say that the dev shell's own root element counts. The Angular dev shell started in a custom element `<bc-dev-shell>`, where the cockpit has a `<div>`.
The fix: Added that the dev shell starts in a `<div>` like the cockpit, and that an Angular dev shell gives its root component an attribute selector such as `div[bc-dev-shell]`.

## F-57 The compare test needs to make two harmless differences equal

Where: `references/dev-shell.md`, section "A browser test for it"
Found while: writing DS-019 for the Angular dev shell
The problem: The text says to compare the custom properties of the theme and the module's style in the shadow root. The Angular CLI writes the theme stylesheet again with other spaces and quotes, and the dev shell compiles the module's source while the cockpit runs its production build, with another number in Angular's `_ngcontent-ng-c…` attributes. A plain text compare fails although nothing is wrong.
The fix: Added a paragraph that names both differences and how the test makes them equal.

## F-58 Where an answered entry of the draft of questions goes

Where: `references/working-in-stories.md`, section "Questions never block"
Found while: writing the answer to a question of the draft
The problem: The text says to write the answer into the entry, and moves entries to `plan/QUESTIONS.md` only at the end of the plan. It did not say whether an answered entry stays in the draft, where step 7 of every story reads and deletes entries.
The fix: Added that an answered entry moves to `plan/QUESTIONS.md` under its topic, with its answer, so the draft holds only open questions.

## F-59 What the choice of the workflow module in the dev shell changes

Where: `references/dev-shell.md`, section "What it shows"
Found while: building the choice of the workflow module on the start page of the dev shells (DS-024)
The problem: The start page offers the choice of the workflow module, and the page of the columns uses "the workflow module chosen". The text did not say what else the choice changes, nor which module is chosen at the start.
The fix: Added that the module chosen decides whose user tasks and cases the drop-down and the page of the columns show, and that the choice starts with the module id the dev shell was handed.


## F-60 The kit release at the npm tag latest has three conformance modules, not four

Where: `references/conformance-test.md`, section "A module built against the kit loads in your cockpit"
Found while: building the conformance modules and their test for the React cockpit (EXT-040)
The problem: The page says the kit has four conformance modules, with `second-angular-module` and a part of the test with two Angular modules in one page, and tells to give the test all four pages. It also tells to take the kit at the npm tag `latest`. That tag is `1.0.0`, and its `dist/conformance` has only `react-module`, `vue-module` and `angular-module`. The fourth module is only on `main` of the kit, for the next release. The test of `1.0.0` refuses an unknown module id, so a setup that follows the page and passes four pages fails.
The fix: The page now says that release `1.0.0` has three modules and the fourth comes with the next release. The setup script reads the modules from `dist/conformance/wm`, registers each, and `BC_USER_TASK_PAGES` names exactly these.

## F-61 The example of the conformance run names the dev server as the cockpit address

Where: `references/conformance-test.md`, section "A module built against the kit loads in your cockpit", step 5
Found while: running the conformance test of the kit against the simulator (EXT-040)
The problem: The example sets `BC_COCKPIT_URL=http://localhost:5173`, the port of the dev server. Against the simulator the browser must open the simulator, as project.md says, or the paths below `/wm/` and the GUI API do not answer and the login cookie is missing.
The fix: Step 5 now says the address is the simulator's, and the example uses `http://127.0.0.1:8079` with the three pages of release `1.0.0`.

## F-62 With hosting behind, the start warning about spa-default-file is not explained

Where: `references/backend.md`, section "The configuration" (the list of keys of `application.yaml`)
Found while: running the route tests of the backend without the profile `ui-dev-server` (PKG-024)
The problem: The page says `application.spa-default-file` only matters for `embedded`. But cockpit 1.0.0 warns at every start of a `behind` backend that the key is missing, "the configuration is incomplete". An agent that treats every warning in a log as a fault would set the key to a file the application does not have.
The fix: The page now says the warning comes with `behind` and stays, because the nginx answers an unknown path with `index.html`.

## F-63 The three blueprint applications cannot run side by side

Where: `references/blueprints-check.md`, section "Running the cockpit against the blueprints"
Found while: running the user interface against a running backend with the blueprint applications (EXT-058)
The problem: The page says to start the blueprint applications against the backend, as if together. All three listen on port 8080 and bring the same workflow module id `loan-approval`, and a cockpit keeps one address per module id. Nothing says how to move one to another port so the cockpit finds it, and nothing says that the cockpit keeps the rows of an earlier run while the application, with its in-memory database, forgets them. A test that took the first "Assess risk" row opened a task of a stopped run and got 404 from the module.
The fix: The page now says to run them one after the other, names `--server.port` and the key `vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri`, and says to look for the rows of the loan started in this run, by the id the start address answers.

## F-64 A white list in the dark look

Where: `references/behaviour.md`, section "The tools and the look of a list"; `references/reference-1.0.0.md`, item `TL-032`
Found while: building the switch between the light and the dark look (a `CUST-` item from `Q-THEME`)
The problem: the text said the background of every list is white. With a dark look the white list glared and hid the light text of the rows. Neither the section nor `TL-032` said what a dark look takes.
The fix: the section and `TL-032` now say that the list is white in the light look and takes the dark background of the theme, for example the paper colour of the design library, in a dark look.


## F-65 The simulator invents its own names of persons and the title

Where: `references/project.md`, section "The simulator of the UI repository"
Found while: running the specs of the task page and the case page against the running cockpit
The problem: the text says the simulator, the tests and `keycloak/realm.json` use the same users,
but not that the simulator must answer a person the way the cockpit does. The generated simulator
answered `displayShort` with the first name (`Jane`), the cockpit with its Keycloak directory
answers `Doe, J.`. The simulator also answered another short title than the backend. So ACT-019,
WP-001 and every test that names a person passed only against the simulator.
The fix: the simulator answers `display` and `displayShort` as the user directory of the backend
gives them, and the titles of `GET /app/info` as the backend's `application.yaml` has them.

## F-66 Nothing says which end-to-end tests run against the running cockpit, and how

Where: `references/blueprints-check.md`, section "Running the cockpit against the blueprints"
Found while: running the end-to-end tests of the module parts against the running cockpit
The problem: the last check runs the blueprints and the conformance test against the backend, but
the specs of module loading, extension points and module columns ran against the simulator only.
Their fixtures depend on controls only the simulator has: a login without the identity provider,
reports without the BPMS API user, forgetting all data and removing a module. Two traps came up
only against the backend: the rows of earlier runs, and an update event that comes a moment after
the list loaded, so a test that answered a held request before the browser asked for it hung.
The fix: a paragraph says which specs run against the running cockpit and what the switch of the
fixtures changes: login at the identity provider, the BPMS API user, a server of the built test
modules, hiding a module with a group nobody has, emptying the data at the start of a run, and
waiting for the request itself.

## F-67 "What loading costs" leaves open how the framework of the cockpit changes the numbers

Where: `references/module-loading.md`, section "What loading costs"
Found while: measuring the loading paths of the three cockpit frontend blueprints in the React cockpit (MEASUREMENTS.md, part B)
The problem: the text said "How the framework of the cockpit changes these numbers is still open". Measured in the React cockpit, the bytes and the local time of the module stay the same, but the cockpit adds a round trip before every form (it reads the user task first), the module part gets about 100 ms slower on the slow line because the cockpit's own requests share it, and a cockpit with `Q-OWN-WINDOW` loads a whole page for every task (about 450 ms on the slow line with a warm cache).
The fix: a short paragraph with the result for a React cockpit; a Vue and an Angular cockpit stay open.

## F-68 The statements about the blueprints' nginx image and their new builds are out of date

Where: `references/module-loading.md`, section "What loading costs"
Found while: building the blueprints twice and serving them with nginx for the measurement of the loading paths
The problem: the text said the nginx image of the blueprints does not compress, and that a new build makes React fetch its framework chunk again while Vue and Angular keep theirs. Today the image has `gzip on`, the React blueprint keeps its framework chunk (3 KB for a new build), and the Angular blueprint fetches its framework chunk again (52 KB), because the chunk imports helpers from `main-<hash>.js`, which gets a new name with every build.
The fix: the sentence about gzip says the image switches gzip on, and one bullet names the new behaviour of the later blueprint builds. The fault of the Angular blueprint's build belongs to the blueprints, not to the skill.

## F-69 "Cells drawn by a workflow module" names a direction no probe had tried

Where: `references/module-loading.md`, section "Cells drawn by a workflow module"
Found while: probing cells drawn by a React, a Vue and an Angular module in the list of the React cockpit (MEASUREMENTS.md, part A)
The problem: the text called the direction "one framework runtime per module and many mounts" unproven. In the React cockpit it worked for every pair and for Vue and Angular side by side: at most 18 cells at once with 30,000 rows, 1 to 2 MB more heap after 32,000 mounts, no frame over 50 ms while scrolling, a click shown within 12 ms (29 ms with zoneless Angular), and no state kept by a cell.
The fix: a short paragraph with the result. The rule stays: not asked and not generated until the comparison with Module Federation and other cockpit frameworks is done.

## F-70 The skill forbids the BOM of Spring Cloud, but a newer Spring Boot needs it

Where: `references/backend.md`, section "The parent pom"
Found while: moving the backend from Spring Boot 4.1.3 to 4.2.1
The problem: the text says the application chooses its Spring Boot itself, and also "Do not import `spring-cloud-dependencies`". Cockpit 1.0.0 brings the gateway of the Spring Cloud train 2025.1, which accepts Spring Boot 4.0 and 4.1 only. On 4.2.1 the start ended with `CompatibilityNotMetException`.
The fix: the ban holds for the Spring Boot of the cockpit only. A new section "A newer Spring Boot" says to import the train built for the chosen Spring Boot, 2026.0 for 4.2. With it all 32 integration tests of the backend pass.

## F-71 The skill let an Angular dev shell stay on a version that needs an internal class of Angular

Where: `references/rough-edges.md`, section "Angular in a shadow root"; `references/project.md`, sections "The dev shell libraries" and "The three test modules"; `references/module-loading.md`, section "Nothing is shared"; `references/interview.md`, `Q-MODULE-FRAMEWORKS`
Found while: moving the Angular dev shell from Angular 20 to 22
The problem: finding F-55 described a way around the styles of Angular 20 with the internal `ɵSharedStylesHost`. Angular 21 has the same fault, which the text did not say, and nobody told the user of the interview that Angular 22 is the first version without it. The text also asked every Angular module for `provideZonelessChangeDetection()`, which is the default since Angular 21.
The fix: the skill asks for Angular 22 or newer for the dev shell and for modules whose components have styles, names what TypeScript 6.0 wants, and drops the way around. In the generated dev shell the way around is gone, and the comparison with the cockpit (DS-018, DS-019) still passes.

## F-72 The checklist of a project had links to pages only the skill has

Where: `SKILL.md`, section "Phase 2: generate"
Found while: checking the links of this repository before it was published
The problem: The skill says to copy `references/reference-1.0.0.md` into `CHECKLIST.md`. Its five links to other pages of the skill then lead nowhere.
The fix: the step says to turn each link into the full address of the page in vanillabp/skills.

## F-73 A browser that goes away can still leave an error in the log

Where: `references/backend.md`, section "When a browser goes away"; `references/reference-1.0.0.md`, item `BE-033`
Found while: reading the log of the backend after the end-to-end tests against the running cockpit
The problem: the chain lets the dispatches `ASYNC` and `ERROR` through. When Tomcat finds the connection gone before Spring does, it includes the error page into the answer that has started already. That dispatch is an `INCLUDE`, the chain refused it, and the log held "Access Denied" with a stack trace.
The fix: the rule names `INCLUDE` as well, as `container` does on `main`. The same tests then left no error in the log.
