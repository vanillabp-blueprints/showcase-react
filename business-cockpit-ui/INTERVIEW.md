# Interview

Reference: 1.0.0
Started: 2026-12-20
Last answer: 2026-12-20
UI repository: /home/vscode/worktrees/wg7-react/business-cockpit-ui, a folder of the Git repository /home/vscode/worktrees/wg7-react (the user's decision)
Backend repository: /home/vscode/worktrees/wg7-react/business-cockpit-backend, a folder of the same Git repository (the user's decision); the check scripts reach it as `../business-cockpit-backend`
Answered: 68 of 68 questions that apply

Nobody was asked in this run. The answers come from `../PRESETS.md` and from `plan/DECISIONS.md`,
the answers the user gave in the earlier run of the Vue example. The user's brief: the answers of
the Vue example stay as they are, apart from the answers about the framework (React 19 with MUI).
An answer that neither file gives is the default of the skill, marked with "(default of the skill,
not in PRESETS.md)".

## Q-FRAMEWORK

Which UI framework does the cockpit use, and which version?

Answer: React 19.3 (npm: `react` 19.3.1 and `react-dom` 19.3.1)
Source: PRESETS.md
Check: `npm view react version` gives 19.3.1, the newest release (2026-10-14), so it is in active
support.

## Q-DESIGN-LIBRARY

Which component or design library, and which version?

Answer: MUI (Material UI) 9.6: `@mui/material` 9.6.0 with `@emotion/react` 11.14 and
`@emotion/styled` 11.14
Source: PRESETS.md
Check: `npm view @mui/material@9.6.0 peerDependencies` names `react` and `react-dom`
`^17.0.0 || ^18.0.0 || ^19.0.0`, `@emotion/react` `^11.5.0` and `@emotion/styled` `^11.3.0`. So it
supports React 19.3. 9.6.0 is the newest release (2026-11-23).

## Q-MODULE-FRAMEWORKS

Which frameworks, and which versions, do the workflow modules use for their forms and pages?

Answer: React 19, Vue 3.5, Angular 20 (zoneless). Three dev shells: React, Vue and Angular.
Source: PRESETS.md; plan/DECISIONS.md (`Q-DRAFT-ANGULAR-NEWEST`: the cockpit and the dev shells stay
on Angular 20, the three test modules take the newest release side by side)
Check: Vue 3.5.48 is the newest Vue. Angular 22.3 is the newest Angular; Angular 20 still gets
patches (20.3.36 on 2026-12-02), so it is in its long-term support.

## Q-DEV-SHELL-DESIGN-LIBRARIES

Which component library does each dev shell of a framework other than React use?

Answer: the library of the same family, as the skill proposes. Vue dev shell: Vuetify 4.4
(`vuetify` 4.4.1). Angular dev shell: Angular Material 20.2 (`@angular/material` 20.2.14).
Source: PRESETS.md
Check: `npm view vuetify@4.4.1 peerDependencies` names `vue` `^3.5.0 || ^3.6.0-0`.
`npm view @angular/material@20.2.14 peerDependencies` names `@angular/core` `^20.0.0 || ^21.0.0`.
Both fit `Q-MODULE-FRAMEWORKS`.

## Q-BUNDLER

Which build tool builds the cockpit?

Answer: Vite 8.4 (`vite` 8.4.4) with `@vitejs/plugin-react` 6.3.1
Source: PRESETS.md
Check: both are the newest releases; `@vitejs/plugin-react@6.3.1` has the peer `vite` `^8.0.0`.

## Q-DESIGN-SYSTEM

Does your organisation have a design system which sets colours and fonts?

Answer: yes, https://github.com/vanillabp/design-system at commit
`0beb2da7e29008ac9ac1ee33cbd06b9efde1fd5b` (2026-11-29, the head of `main` on 2026-12-20). CSS
tokens in `tokens/` (`colors.css`, `typography.css`, `spacing.css`, `shape.css`, `fonts.css`),
logos and the favicon in `assets/logo`, the font Carlito in `assets/fonts`, the rules in
`guidelines/DESIGN.md`.
Source: PRESETS.md
Check: the files are there at this commit. JetBrains Mono is not a file in `assets/fonts`:
`tokens/fonts.css` loads it from Google Fonts with an `@import`. The theme library takes it the same
way.

## Q-THEME

Colours, fonts, logo, spacing, colours of the rows, dark mode, chart colours.

Answer:
- Colours, fonts, logo, spacing: the values of the design system (`Q-DESIGN-SYSTEM`). Fonts:
  Carlito for text, JetBrains Mono for code. Logo: `assets/logo/vanillabp-logo-light.svg`, and
  `vanillabp-logo-dark.svg` in the dark mode. Favicon: `assets/logo/favicon.svg` with
  `favicon.ico` as the fallback.
- Dark mode: yes. It follows the setting of the operating system. The menu has a switch
  `system` / `light` / `dark`, which overrides the setting of the browser; the choice is kept as a
  user setting under the key `bc:theme`.
- Colours of the rows: our own values for green (new), amber (changed), red (removed) and grey
  (ended), each in a light and a dark form, and the lighter text of a suspended row. The design
  system has none of these. (default of the skill, not in PRESETS.md: the defaults of MUI; new
  `success.main`, changed `warning.main`, removed `error.main`, each as a background with 12 %
  opacity in light and 24 % in dark; ended `grey[200]` in light and `grey[800]` in dark; suspended
  text `text.secondary`)
- Chart colours: not asked, because `Q-SCREENS` has no dashboard.
Source: PRESETS.md; plan/DECISIONS.md (`Q-DRAFT-THEME-SETTING`, `Q-DRAFT-THEME-ROW-TOKENS`)
Note: the dark mode, the switch in the menu and the favicon have no item in the reference. They
become `CUST-` items of `CHECKLIST.md`.

## Q-THEME-TOKENS

Shall the theme be handed to module parts as CSS custom properties?

Answer: yes
Source: PRESETS.md

## Q-STATE-MARKERS

How does a user task or a case show its state?

Answer: `none`: the look of the cockpit, no symbols
Source: PRESETS.md

## Q-WORDING

Which word does the user interface use for a business case?

Answer: `Case` in English, `Vorgang` in German, `Dossier` in French, `Caso` in Spanish
Source: PRESETS.md

## Q-CASE-KIND

Which field names the kind of a case?

Answer: the case title: `workflowTitle` in the task list, `title` in the case list, a text per
language. The workflow modules have to report the same title for every case of a kind.
Source: PRESETS.md

## Q-AVATARS

Are there pictures of persons?

Answer: no, initials only
Source: PRESETS.md

## Q-LANGUAGE-DEFAULT

Which language is the default?

Answer: English
Source: PRESETS.md

## Q-LANGUAGE-SWITCH

Can the user switch the language?

Answer: yes
Source: PRESETS.md

## Q-LANGUAGES

Which languages are offered?

Answer: English (the default), German, French, Spanish. The backend names them as `en,de,fr,es`.
Source: PRESETS.md

## Q-SCREENS

Which screens exist beyond the minimum?

Answer: the minimum (`/tasks`, `/my-tasks`, one case list) and the notification settings. No
dashboard.
Source: PRESETS.md

## Q-DASHBOARD

Not asked, because `Q-SCREENS` has no dashboard.

## Q-SUB-LISTS

Are there sub-lists?

Answer: none
Source: PRESETS.md

## Q-NOTIFICATIONS

Is there a screen where the user sets up notifications?

Answer: yes
Source: PRESETS.md

## Q-ROUTES

Which paths do the screens have, and are they translated?

Answer: translated paths, one per language; the path of each language works in every language.
Order: all tasks, my tasks, a task, case list, a case, notifications.

| Language | All tasks   | My tasks          | A task           | Case list    | A case            | Notifications         |
|----------|-------------|-------------------|------------------|--------------|-------------------|-----------------------|
| English  | `/tasks`    | `/my-tasks`       | `/tasks/<id>`    | `/workflows` | `/workflows/<id>` | `/notifications`      |
| German   | `/aufgaben` | `/meine-aufgaben` | `/aufgaben/<id>` | `/vorgaenge` | `/vorgaenge/<id>` | `/benachrichtigungen` |
| French   | `/taches`   | `/mes-taches`     | `/taches/<id>`   | `/dossiers`  | `/dossiers/<id>`  | `/notifications`      |
| Spanish  | `/tareas`   | `/mis-tareas`     | `/tareas/<id>`   | `/casos`     | `/casos/<id>`     | `/notificaciones`     |

The page of a task or a case takes the path of its list with the id. The singular paths used
before still open the page and replace the address with the path of the viewer's language, so links
in mails sent earlier keep working: `/aufgabe/<id>`, `/tache/<id>`, `/tarea/<id>` for a task and
`/vorgang/<id>`, `/dossier/<id>`, `/caso/<id>` for a case. (`/task/<id>` and `/aufgabe/<id>` are
item `TF-014` of the reference; the others become a `CUST-` item.)
Source: PRESETS.md (the words of every language were read back and agreed in the earlier run)

## Q-VISIBLE-GROUPS

Do some groups of users see other screens or menu entries?

Answer: no, everybody sees the same
Source: PRESETS.md

## Q-FOLLOW-UP

Is there a follow-up feature?

Answer: yes; the task comes back at the start of its day, in the time zone of the browser
Source: PRESETS.md

## Q-CLOSED-TASKS

Are closed user tasks shown?

Answer: yes
Source: PRESETS.md

## Q-PRIMARY-FILTERS

Which primary filters does the task list offer, and which is the default?

Answer: `OpenTasksWithoutFollowUp` (the default), `OpenTasksWithFollowUp`, `ClosedTasksOnly`.
`OpenTaskOnlyFollowUp` is not offered; the follow-up feature itself stays on.

| Primary filter             | English  | German       | French          | Spanish        |
|----------------------------|----------|--------------|-----------------|----------------|
| `OpenTasksWithoutFollowUp` | Open     | Offen        | Ouvertes        | Abiertas       |
| `OpenTasksWithFollowUp`    | All open | Alle offenen | Toutes ouvertes | Todas abiertas |
| `ClosedTasksOnly`          | Closed   | Erledigt     | Terminées       | Cerradas       |

Source: PRESETS.md

## Q-WORKFLOW-FILTERS

Which primary filters does the case list offer, and which is the default?

Answer: `InProgress` (the default) and `Done`.

| Primary filter | English     | German         | French   | Spanish     |
|----------------|-------------|----------------|----------|-------------|
| `InProgress`   | In progress | In Bearbeitung | En cours | En curso    |
| `Done`         | Done        | Abgeschlossen  | Terminés | Finalizados |

Source: PRESETS.md

## Q-NOTES

Can user tasks and cases carry notes?

Answer: yes
Source: PRESETS.md

## Q-TASK-COLUMNS

Which fixed columns does the task list have, and in which order?

Answer: id, business id, case kind, title, due, assignee, candidate users, notes, follow-up, ended
Source: PRESETS.md (read back and confirmed in the earlier run)

## Q-WORKFLOW-COLUMNS

Which fixed columns does the case list have, and in which order?

Answer: id, business id, title, notes, created, ended. No column case kind, because the kind is
the title (`Q-CASE-KIND`).
Source: PRESETS.md

## Q-MODULE-COLUMNS

Do the workflow modules add columns of their own?

Answer: yes
Source: PRESETS.md

## Q-BULK-ACTIONS

Which actions are offered for several selected tasks or cases?

Answer: tasks: claim, propose to a person, mark as read or unread, follow-up, notes. Give back
(unclaim) is not offered for several tasks. Cases: notes.
Source: PRESETS.md

## Q-CLAIM

Is claiming informal, or hard?

Answer: hard
Source: PRESETS.md

## Q-PAGE-SIZE

How many rows does one page of a list load?

Answer: 20
Source: PRESETS.md

## Q-MAX-LIST-ENTRIES

How many entries does a list show at most?

Answer: 100,000
Source: PRESETS.md

## Q-HEADER

What does the application header show in the views where no user task is open?

Answer: the title, the toggle of the lists, the user and the menu
Source: PRESETS.md

## Q-TASK-PAGE-AREAS

Which areas does the cockpit lay out on the page of a user task?

Answer: `body`, `information`, `actions`, and always `all`
Source: PRESETS.md

## Q-WORKFLOW-PAGE-AREAS

Which areas does the cockpit lay out on the page of a case?

Answer: `body`, `information`, `actions`, and always `all`
Source: PRESETS.md

## Q-TASK-INFORMATION-AREA

Which information about the task do the workflow modules show in the area `information`?

Answer: business id, case title
Source: PRESETS.md

## Q-TASK-HEADER-INFO

Which information about the open user task does the application header show?

Answer: nothing
Source: PRESETS.md

## Q-TASK-HEADER-ACTIONS

Which actions on the open user task does the application header offer?

Answer: claim and give back, propose to a person, follow-up, note, mark as unread
Source: PRESETS.md

## Q-WORKFLOW-HEADER-INFO

Which information about the open case does the application header show?

Answer: nothing
Source: PRESETS.md

## Q-WORKFLOW-HEADER-ACTIONS

Which actions on the open case does the application header offer?

Answer: note
Source: PRESETS.md

## Q-OWN-WINDOW

Does a user task open in a tab of its own?

Answer: yes. A task that has ended (completed or cancelled) is left with "back to the list"
without the question about lost input (item `TF-017` of the reference). The header of the task tab
has no toggle of the lists (item `NAV-006`).
Source: PRESETS.md

## Q-LIVE-MODE

How do lists react to changes?

Answer: `live`
Source: PRESETS.md

## Q-EXTENSION-POINTS

Which extension points exist beyond the four minimum ones?

Answer: `Header`: yes. `Pages`: no. No other. The parts of `Header` show in the header of the main
window only, not in the header of a task tab. This has no item in the reference and becomes a
`CUST-` item.
Source: PRESETS.md

## Q-CELL-RENDERING

Answer: no
Not asked, because the feature is not available yet.
Wish for later: the user wants workflow modules to draw cells of a list themselves (PRESETS.md).
It gets no `CUST-` item; the hand-over names it once as a wish for later (plan/DECISIONS.md,
`Q-DRAFT-CELL-RENDERING`).

## Q-UI-URI-TYPE

Which values of `ui-uri-type` does this user interface understand?

Answer: `ES_MODULES`, `EXTERNAL`
Source: PRESETS.md

## Q-DATA-ENTRY-LIMIT

How large may a data entry of a module be, together with every file it imports?

Answer: 32 KB before compression
Source: PRESETS.md

## Q-BACKEND

Shall the skill create the backend repository?

Answer: yes, in the folder `business-cockpit-backend` of the same Git repository
Source: PRESETS.md

## Q-BUILD-TOOL

Which build tool builds the Java side, Maven or Gradle?

Answer: Maven
Source: PRESETS.md

## Q-BACKEND-FRAMEWORK

Not asked, because a backend the skill creates is a Spring Boot application.

## Q-LOGIN-KIND

How does a user log in?

Answer: `oidc`, with the Keycloak of the `docker-compose.yaml`
Source: PRESETS.md

## Q-TOKEN

Where does the browser keep the login?

Answer: `cookie`. It is the only choice today, because the cockpit reads the token only from its
cookie.
Source: PRESETS.md

## Q-HOSTING

Where does the user interface run?

Answer: `behind`: an nginx image of its own serves the user interface, and the backend passes every
path it does not know to it through a Spring Cloud Gateway route `/**`.
Source: PRESETS.md

## Q-LOGIN

Which paths does the login use?

Answer: `/oauth2/authorization/<id>`, `/login/oauth2/code/<id>`, `/logout`
Source: PRESETS.md

## Q-LOGOUT

What does the logout of the menu end?

Answer: `provider`: the login in the cockpit and the session at Keycloak
Source: PRESETS.md

## Q-COCKPIT-VERSION

Which Business Cockpit does it run against?

Answer: group `io.vanillabp.businesscockpit`, version `1.0.0`
Source: PRESETS.md
Check: `maven-metadata.xml` of `business-cockpit` on Maven Central names `1.0.0` as the latest
release, and `official-gui-api-server` 1.0.0 is there.

## Q-COCKPIT-REPOSITORY

From which Maven repository are the cockpit jars loaded?

Answer: Maven Central: releases from `repo1.maven.org`, snapshots from
`central.sonatype.com/repository/maven-snapshots`, no token
Source: PRESETS.md

## Q-UI-JAR

Maven coordinates of the UI jar.

Answer: `com.acme:business-cockpit-ui:0.1.0-SNAPSHOT`
Source: PRESETS.md; plan/DECISIONS.md (`com.acme` is the chosen value, not a placeholder)

## Q-TYPES-JAR

Maven coordinates and Java package of the types jar.

Answer: `com.acme:business-cockpit-ui-types`, package `com.acme.cockpit.ui`; the module `types` of
the backend repository
Source: PRESETS.md; plan/DECISIONS.md

## Q-MAVEN-REPOSITORY

Into which Maven repository is the UI jar uploaded?

Answer: a local file repository only, for now. No credentials. The upload script still uses HTTP
`PUT`, against a small local server that stores into a folder. The address and the names of the
credential variables are configurable, so a company repository can be set later.
Source: PRESETS.md; plan/DECISIONS.md (`Q-DRAFT-MAVEN-NPM-REPOSITORIES`)

## Q-NPM-SCOPE

The npm scope and names of the published libraries, and the npm registry.

Answer: scope `@acme`: `@acme/bc-types`, `@acme/bc-module-kit`, `@acme/bc-module-host`,
`@acme/bc-theme`, `@acme/bc-dev-shell-react`, `@acme/bc-dev-shell-vue`,
`@acme/bc-dev-shell-angular`. Registry: the organisation has no registry of its own, so the
packages go to the local Verdaccio of the `docker-compose.yaml`, `http://localhost:4873`, no token
(default of the skill, not in PRESETS.md: PRESETS.md names npmjs.org with nothing published, and
plan/DECISIONS.md, `Q-DRAFT-MAVEN-NPM-REPOSITORIES`, says local only). Nothing is published to
npmjs.org.
Source: PRESETS.md; plan/DECISIONS.md

## Q-BACKEND-COORDINATES

Group id and artifact id of the backend repository, and the Java package of the application.

Answer: `com.acme:business-cockpit-backend`, package `com.acme.cockpit`; modules `types` and
`application`
Source: PRESETS.md; plan/DECISIONS.md

## Q-JAVA-VERSION

Which Java version does the backend build with?

Answer: 25
Source: PRESETS.md
Check: OpenJDK 25 is installed; the `business-cockpit` library needs 21 or later.

## Q-OIDC-PROVIDER

Which OIDC provider?

Answer: the Keycloak of the `docker-compose.yaml`: realm `business-cockpit`, client
`business-cockpit`, the user id from `preferred_username`
Source: PRESETS.md

## Q-USER-DIRECTORY

Where does the backend find the users and their groups?

Answer: `keycloak`
Source: PRESETS.md

## Q-AVATAR-SOURCE

Not asked, because `Q-AVATARS` is no.

## Q-AVATAR-CACHE

Not asked, because `Q-AVATARS` is no.

## Q-LIST-CONTROLLERS

Which lists of user tasks and cases get a controller in the backend?

Answer: all user tasks (`/tasks`), the user's own tasks (`/my-tasks`), the case list; each with the
visibilities the cockpit ships. No lists of roles. The controller of the workflow modules is no list
on a screen; the backend always has it, because the module loader asks it which modules the user
may load.
Source: PRESETS.md

## Q-BPMS-API-USER

The workflow modules report to the BPMS API with HTTP basic. Which user name and password?

Answer: user name from `BPMS_API_USERNAME`, password from `BPMS_API_PASSWORD`; `local` values in
`application-local.yaml`
Source: PRESETS.md

## Q-KAFKA

Do the workflow modules report through Kafka as well?

Answer: no
Source: PRESETS.md

## Q-MAIL

Does the backend send notification e-mails?

Answer: yes; Mailpit in the `docker-compose.yaml` catches them
Source: PRESETS.md

## Q-E2E-TOOL

Which tool runs the end-to-end tests of the UI repository?

Answer: Playwright (`@playwright/test` 1.66)
Source: PRESETS.md

## Q-MEMORY-LIMIT

How much JavaScript heap may the browser use after the memory test?

Answer: 150 MB
Source: PRESETS.md
