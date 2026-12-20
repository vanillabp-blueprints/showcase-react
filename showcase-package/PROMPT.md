# Build the loan service

Platform: Spring Boot 4.1.x
Frontend-Framework: Vue 3.5 with Vuetify 4.3 and Vite (use theme-variables provided by the business-cockpit to make it look and feel the same way)

Process engine: camunda7, camunda8, operaton, cibseven
(the BPMS the service runs its processes on, build-test use only camunda7 but configurations for a are provided and test manually)

## The Business Cockpit you connect to

The bank's Business Cockpit exists already. Do not build a cockpit. These are its coordinates:

| Placeholder                        | Value                            | What it is                                                                                                                                                           |
|------------------------------------|----------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `{{COCKPIT_URL}}`                  | `http://localhost:8080` (in the dev container; from outside `http://localhost:<8080 + $HOST_PORTOFFSET>`). BPMS API of the cockpit: `http://localhost:8080/bpms/api/v1_1`, user `bpms-api`, password `local-bpms-api-password` | Address of the running cockpit for development and tests. The service reports its tasks and cases there, and the cockpit loads the service's parts from the service. |
| `{{COCKPIT_UI_REPOSITORY}}`        | Folder `business-cockpit-ui` of `git@github.com:vanillabp-blueprints/showcase-react.git` (`CHECKLIST.md`, `INTERVIEW.md`, `HANDOVER.md` and `README.md` in it) | Repository of the cockpit's user interface: its contract with workflow modules, extension points (header, areas) and dev shells. Read it when you need the contract. |
| `{{COCKPIT_BACKEND_REPOSITORY}}`   | Folder `business-cockpit-backend` of `git@github.com:vanillabp-blueprints/showcase-react.git` (`docker-compose.yaml` with Keycloak, MongoDB and Mailpit; start with the profile `local`) | Repository of the cockpit's backend: login, groups, how a workflow module registers.                                                                                 |
| `{{COCKPIT_UI_FRAMEWORK}}`         | Vue 3.5 with Vuetify 4.3 (cockpit and module parts in Vue; React 19 and Angular 20 zoneless are supported by the kit) | Framework and version for the module parts (forms, case pages, header buttons), as the cockpit was generated.                                                        |
| `{{COCKPIT_NPM_REGISTRY}}`         | Local Verdaccio `http://localhost:4873` (from outside `<4873 + $HOST_PORTOFFSET>`), started by the `docker-compose.yaml` in `business-cockpit-ui`; authentication line of the local `.npmrc`: `//localhost:4873/:_authToken=fake`; other packages pass through from npmjs.org | npm registry that holds the cockpit's packages.                                                                                                                      |
| `{{COCKPIT_NPM_SCOPE}}`            | `@acme` | npm scope of the cockpit's packages.                                                                                                                                 |
| `{{COCKPIT_TYPES}}`                | `@acme/bc-types@0.1.0-SNAPSHOT` | Package and version of the cockpit's types library.                                                                                                                  |
| `{{COCKPIT_MODULE_KIT}}`           | `@acme/bc-module-kit@0.1.0-SNAPSHOT` | Package and version of the cockpit's module kit, the one package a module part installs.                                                                             |
| `{{COCKPIT_MODULE_HOST}}`          | `@acme/bc-module-host@0.1.0-SNAPSHOT` | Package and version of the module host, for browser tests of the module parts.                                                                                       |
| `{{COCKPIT_THEME}}`                | `@acme/bc-theme@0.1.0-SNAPSHOT` | Package and version of the cockpit's theme.                                                                                                                          |
| `{{COCKPIT_DEV_SHELL}}`            | `@acme/bc-dev-shell-vue@0.1.0-SNAPSHOT` | Package and version of the dev shell for `{{COCKPIT_UI_FRAMEWORK}}`.                                                                                                 |
| `{{COCKPIT_MAVEN_REPOSITORY}}`     | Cockpit libraries `io.vanillabp.businesscockpit`: Maven Central, snapshots from `https://central.sonatype.com/repository/maven-snapshots/` (no token). The `com.acme` jars: the local Maven repository of the machine (`mvn install` in `business-cockpit-backend`) | Maven repository that holds the cockpit's Java artifacts.                                                                                                            |
| `{{COCKPIT_TYPES_JAR}}`            | `com.acme:business-cockpit-ui-types:0.1.0-SNAPSHOT`, Java package `com.acme.cockpit.ui` | Maven coordinates of the cockpit's types jar.                                                                                                                        |
| `{{COCKPIT_BACKEND_DEPENDENCIES}}` | Version `1.0.0-SNAPSHOT`, group `io.vanillabp.businesscockpit`: `business-cockpit-bom` (import), `business-cockpit-spring-boot-support`, and the adapter of the BPMS: `businesscockpit-camunda7-adapter-spring-boot`, `businesscockpit-camunda8-adapter-spring-boot`, `businesscockpit-operaton-adapter-spring-boot`, `businesscockpit-cibseven-adapter-spring-boot` | Maven coordinates and versions of the cockpit artifacts a workflow module needs on this platform, for example the cockpit adapter and support library.               |
| `{{COCKPIT_LOGIN}}`                | OIDC with Keycloak (`http://localhost:8180`, from outside `<8180 + $HOST_PORTOFFSET>`), realm `business-cockpit`, client `business-cockpit`, user id from `preferred_username`; the browser keeps the login in a cookie (`/oauth2/authorization/keycloak`, `/logout`); groups come from Keycloak and the backend passes them on. Test users (password equals the name): `jane` (RISK_ASSESSMENT, LOAN_OFFICERS, LOAN_APPROVAL), `john` (ADMIN, RISK_ASSESSMENT, CUSTOMER_SERVICE), `joe` (ADMIN), `mary` (LOAN_APPROVAL_USERS), `alice`, `erin` (LOAN_APPROVAL_REQUEST_LOAN, LOAN_APPROVAL_CALL_CUSTOMER), `lea` (LOAN_APPROVAL_CHANGE_ADVISOR), `bob` (LOAN_APPROVAL_ASSESS_RISK), `carol` (LOAN_APPROVAL_ASSESS_RISK, LOAN_APPROVAL_APPROVE_LOAN), `dave` (LOAN_APPROVAL_APPROVE_LOAN), `clerk` (clerks), `officer` (LOAN_OFFICERS), `visitor` (no group) | How users log in (identity provider, client, token), how groups reach the service, and the test users with their passwords.                                          |
| `{{COCKPIT_LANGUAGES}}`            | English (default), German, French, Spanish (`en`, `de`, `fr`, `es`); the cockpit sets the property `language` of every part to the user's language code and sets it again when the user switches | Languages the cockpit offers, and how a module part learns the user's language.                                                                                      |

## What to build

One service on the platform above, with two workflow modules:

- `loan-approval`: loan requests, overdraft requests, and the credit check both of them use.
- `loan-maintenance`: the register of paid-out loans and the portfolio review.

Both modules connect to the existing Business Cockpit. They bring their own parts for it: the
forms of their tasks, the details and columns of their tasks and cases, their case pages, and the
buttons in the cockpit header (request a loan, request an overdraft, start a portfolio review).
Build these parts with the cockpit's own module kit, theme and dev shell listed above.

Everything the business needs is in this package:

- `requirements/BUSINESS-REQUIREMENTS.md`: the business requirement, with acceptance criteria.
- `bpmn/*.bpmn`: the business process models, one per process, with a picture of each next to it.
- `openapi/*.yaml`: the APIs of the surrounding systems.
- `skills/code-review/SKILL.md` and `skills/testing/SKILL.md`: how we review code and how we test.
  Follow them like the other skills.

The models are business models only. Add what the process engine needs to run them, but keep
their business content: names, order, decisions, events. If you think a model is wrong, do not
change its business content; write the question down as said below.

## How

Use the skills you have, `vanillabp` and `business-cockpit-creator`. They decide the structure,
the libraries and the way of working. If a skill asks a question that this package does not
answer, do not wait for an answer: write the question with the default you take into the plan's
questions file, as the skills describe, and go on with that default.

## Done means

- The service builds and starts, and connects to the cockpit at `{{COCKPIT_URL}}`.
- Every surrounding system can be replaced by a simulated one, as section 13 of the requirement
  says. The service runs on a developer's machine with simulated systems only.
- Every acceptance criterion of section 15 has an automated test, and all tests pass.
- A README says how to start the service, the simulated systems and the demo scenarios, and how
  to log in to the cockpit with the test users.
