# Hand-over of the ACME Business Cockpit

This file sums up what was built, how far the checklist goes, and what could come next. To try the
cockpit yourself, follow [Trying it by hand](README.md#trying-it-by-hand).

## What was built

Two repositories, both folders of one Git repository:

- `business-cockpit-ui`, the npm workspaces of the user interface: the single-page application
  in React 19 with MUI, the types library `@acme/bc-types`, the module kit `@acme/bc-module-kit`,
  the module host `@acme/bc-module-host`, the theme `@acme/bc-theme`, three dev shells (React, Vue,
  Angular), the UI jar `com.acme:business-cockpit-ui`, and the nginx image of the user interface.
  The end-to-end tests run against a TypeScript simulator of the cockpit and need no Java.
- `business-cockpit-backend`, a Maven project with the Spring Boot application on the library
  `io.vanillabp.businesscockpit:business-cockpit` 1.0.0, the types jar
  `com.acme:business-cockpit-ui-types`, and a `docker-compose.yaml` with MongoDB, Mailpit,
  Keycloak and the local npm registry Verdaccio.

The main answers of the interview, from `INTERVIEW.md`:

- React 19 with MUI 9 for the cockpit. Workflow modules in React 19, Vue 3.5 and Angular 20.
- The user interface runs behind the backend in an nginx image of its own (`Q-HOSTING` is
  `behind`). The login is OIDC with the Keycloak of the `docker-compose.yaml`, and the logout ends
  the session at Keycloak as well.
- The screens: all tasks, my tasks, one case list and the notification settings. No dashboard.
- Claiming is hard. A user task opens in a tab of its own. Lists update live.
- The page of a user task and of a case lays out the areas `body`, `information`, `actions` and
  `all`. The extension point `Header` exists, in the header of the main window only.
- English by default, with German, French and Spanish. A dark mode that follows the operating
  system, with a switch in the menu.
- The packages go to the local Verdaccio, the UI jar to a local file repository. Nothing is
  published to npmjs.org.

## The result of the checklist

`CHECKLIST.md` is the reference 1.0.0 of the skill plus five wishes of the customer (`CUST-001` to
`CUST-005`). 387 items apply. Every one of them is named by an end-to-end test or, for an item only
a build proves, by a check script of `plan/checks/`. The whole suite runs against the simulator.
The items that do not apply say "not chosen" with the interview answer that rules them out, for
example the pictures of persons (`Q-AVATARS` is no), the embedded and in-front hosting, the
dashboard, the sub-lists and Kafka.

The last check ran against a running backend with the Business Cockpit blueprints as workflow
modules. `plan/RESULT.md` has one line per check of the skill with its result. In short: the
specs of module loading, extension points and module columns, the blueprints, the conformance test
of the VanillaBP kit, live updates, claiming and the search over business data passed against the
running cockpit (70 tests).

## Defaults taken without asking

- The colours of the row markers are the defaults of MUI, because the design system has none.
- The packages go to a local Verdaccio, because the organisation has no npm registry yet.
- `/` opens My tasks. This is the open question `ASK-001` in `plan/QUESTIONS.md`.

## What is not finished

- Docker could not build images on the machine of this run. So the nginx image ran as the official
  nginx image with the configuration and the built files mounted. The build of the image and its
  test `nginx/nginx-image.test.mjs` need a run once `docker build` works again.
- Scrolling through 30,000 rows with the heap limit, the dev shell, and the tests that need a
  second logged-in user or a million rows ran against the simulator only. Against the running
  cockpit they would need 30,000 reports and a second login through Keycloak in the test.
- The integration test `NotificationMailIT` of the backend failed once in the full build, when it
  waited 30 seconds for the mail on a busy machine. It passed alone.
- Wish for later: cells of a list drawn by the workflow module itself. The skill has no such
  feature yet, so it has no checklist item.

## What could come next

Tell us which of these you want. None of them is started.

- A build pipeline for both repositories in the CI you use: build, unit tests, end-to-end tests,
  the nginx image and the jars.
- A coverage report over the unit tests and the end-to-end tests, with a limit the build checks.
- Publishing the UI jar, the types jar and the npm packages to your Maven repository and your npm
  registry, once you have them.
- Updating the dependencies automatically. `renovate.json` is there, Renovate is not switched on.
- Metrics of the backend for your monitoring.
- The end-to-end tests that ran against the simulator only, also against the running cockpit.
