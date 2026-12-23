# ACME Business Cockpit: user interface

This repository holds the user interface of the ACME Business Cockpit and the libraries that the
workflow modules use: the types, the module kit, the module host and the theme. It is one npm
repository with npm workspaces. It needs Node 24 or newer, and no Java.

1. [Building](#building)<br>
   Build every package and the UI jar.
2. [Publishing](#publishing)<br>
   Publish the packages to the local npm registry, and release them.
3. [The nginx image](#the-nginx-image)<br>
   Build the image that serves the user interface in a deployment.
4. [Developing against the simulator](#developing-against-the-simulator)<br>
   Work on the user interface without Java and without a backend.
5. [Developing against the backend](#developing-against-the-backend)<br>
   Work on the user interface with the real login and the real GUI API.
6. [Trying it by hand](#trying-it-by-hand)<br>
   Start the whole cockpit with demo data, step by step.
7. [Running the end-to-end tests against a running cockpit](#running-the-end-to-end-tests-against-a-running-cockpit)<br>
   Which tests can run against a real backend, and how.
8. [Measurements](#measurements)<br>
   What the lists and the parts of the modules cost.

## Building

```bash
npm ci
npm run build
```

`npm run build` builds every workspace in the order of the list in `package.json`, then the UI
jar `com.acme:business-cockpit-ui` in `jars/target/`. The build loads the OpenAPI files of the
Business Cockpit 1.0.0 from Maven Central and generates the client of the GUI API from them. Git
ignores the generated files.

## Publishing

The packages of the scope `@acme` go to the local Verdaccio of the backend repository at
`http://localhost:4873/`, as `.npmrc` says. Every other package comes from npmjs.org.

1. Start the backend repository with `docker compose up`, as its `README.md` says. This starts
   Verdaccio.
2. Run `npm run publish:snapshot`. It builds and publishes the public packages as
   `0.1.0-SNAPSHOT.<N>` with the dist-tag `snapshot`. `N` counts up with each publish.
3. A release version is published with `npm run publish:release`. Set it first with
   `node scripts/set-version.mjs <version>`. It publishes the npm packages with the dist-tag
   `latest`, or `next` for a version such as `1.4.0-snapshot.7`, and then uploads the UI jar.

The user interface runs behind the backend in an nginx image of its own, so the backend takes no UI
jar, and `npm run publish:snapshot` installs none into the local Maven repository.

### The UI jar

`npm run publish:jars` uploads the UI jar, its pom and their checksums (`.sha1`, `.md5`, `.sha256`,
`.sha512`) with HTTP `PUT`. It takes release versions only, never a version that ends in
`-SNAPSHOT`, and it never overwrites a release that is there already. The organisation has no Maven
repository yet, so the default address is a small local server, which stores into the folder
`jars/repository`:

```bash
npm run maven-repository   # http://127.0.0.1:8099, in a second terminal
npm run publish:jars
```

For a company repository, set these environment variables. Never write them into a file of this
repository.

| Variable                             | What it is                                                                     |
|--------------------------------------|--------------------------------------------------------------------------------|
| `BC_MAVEN_REPOSITORY_URL`            | the address of the Maven repository                                            |
| `BC_MAVEN_REPOSITORY_USERNAME`       | the user, when the repository asks for a login                                 |
| `BC_MAVEN_REPOSITORY_PASSWORD`       | the password or the token of that user                                         |
| `BC_MAVEN_REPOSITORY_KEEPS_METADATA` | `true` for Nexus and Artifactory, which write `maven-metadata.xml` themselves  |

## The nginx image

In a deployment the nginx image serves the user interface, and the backend passes every path it
does not know to it. Build it after `npm run build`:

```bash
docker build -t acme/business-cockpit-ui:<version> -f nginx/Dockerfile .
docker run -p 8090:80 acme/business-cockpit-ui:<version>
```

The profile `local` of the backend names http://127.0.0.1:8090. The image answers every path that
is no file with `index.html` and forwards nothing.

## Developing against the simulator

The end-to-end tests run against a simulator written in TypeScript, in `e2e/simulator/`. It
stands in for the cockpit backend and keeps its data in memory. It answers the GUI API, the BPMS
API under `/bpms/api/v1_1` and passes every other path to the dev server.

```bash
npm run simulator   # the simulator at http://127.0.0.1:8079
npm run dev         # the dev server at http://127.0.0.1:5173
```

Open `http://127.0.0.1:8079`, the address of the simulator, not the one of the dev server.

The end-to-end tests start both by themselves:

```bash
npx playwright install chromium   # once
npm run test:e2e
```

The test `EXT-040` checks that a module built against the VanillaBP kit `@vanillabp/bc-module-kit`
loads in this cockpit. It needs the conformance modules of the kit, built once with
`node scripts/build-conformance.mjs` into `dist/conformance`.

## Developing against the backend

You work on the user interface with the dev server of Vite and with the real backend, its login,
its GUI API and its proxy to the workflow modules.

1. Start the backend repository as its `README.md` says, with the profile `ui-dev-server` added
   to `local`. The backend then passes every path it does not know to the dev server.
2. Run `npm run dev`. The dev server listens on `127.0.0.1:5173` and does not start when the port
   is taken, because the backend names this address.
3. Open the address of the backend, `http://localhost:8080`, and log in. Do not open the dev
   server itself.

A change of a file shows in the browser at once. The hot reload connects to port 5173 directly,
because the backend forwards no WebSocket. When the browser cannot reach that port, reload the page
by hand after a change.

## Trying it by hand

These steps start the whole cockpit on a developer's machine: the backend with its services, the
user interface in its nginx image behind the backend, and a blueprint application that fills the
cockpit with user tasks and cases. Run them from the folder that holds both repositories. They need
Docker, Node 24, Java 25 and Maven 3.9. Port 8080 is the cockpit, 8081 the blueprint, 8090 the
nginx image, 8180 Keycloak and 8025 Mailpit.

1. Start the services of the backend: MongoDB, Mailpit, Keycloak and the local npm registry.

   ```bash
   cd business-cockpit-backend
   docker compose up -d
   cd ..
   ```

2. Build the user interface, publish its packages into the local registry, and start the nginx
   image with it.

   ```bash
   cd business-cockpit-ui
   npm ci
   npm run publish:snapshot
   docker build -t acme/business-cockpit-ui:local -f nginx/Dockerfile .
   docker run -d --name acme-cockpit-ui -p 8090:80 acme/business-cockpit-ui:local
   cd ..
   ```

   When `docker build` does not work on your machine, try the classic builder of Docker first:
   `DOCKER_BUILDKIT=0 docker build ...`. Or run the official nginx image with the
   configuration and the built files of this repository instead. It serves the same files:

   ```bash
   docker run -d --name acme-cockpit-ui -p 8090:80 \
     -v "$PWD/business-cockpit-ui/nginx/default.conf:/etc/nginx/templates/default.conf.template:ro" \
     -v "$PWD/business-cockpit-ui/packages/ui/dist:/usr/share/nginx/html:ro" \
     nginx:1.30.9-alpine
   ```

3. Build the backend and start it with the profile `local`. Leave it running in its own terminal.

   ```bash
   cd business-cockpit-backend
   mvn verify
   java -jar application/target/business-cockpit-application-0.1.0-SNAPSHOT.jar --spring.profiles.active=local
   ```

4. Open http://localhost:8080 and log in at Keycloak. Every test user has its own name as the
   password:

   | User      | Password  | Groups                                              | What the user sees                            |
   |-----------|-----------|-----------------------------------------------------|-----------------------------------------------|
   | `jane`    | `jane`    | `LOAN_OFFICERS`, `RISK_ASSESSMENT`, `LOAN_APPROVAL` | the user tasks and cases of the blueprints    |
   | `officer` | `officer` | `LOAN_OFFICERS`                                     | the loan officer of the earlier blueprints    |
   | `mary`    | `mary`    | `LOAN_APPROVAL_USERS`                               | the loan approvals                            |
   | `john`    | `john`    | `CUSTOMER_SERVICE`                                  | the test modules of this repository           |
   | `visitor` | `visitor` | none                                                | no workflow module that names groups          |

5. Fill the cockpit with demo data. In a second terminal, build the blueprint applications once,
   start the one with the user tasks, and start three loan approvals through it. Each start
   answers the id of the loan request, which is the business id of its case and its user tasks.

   ```bash
   cd business-cockpit-ui
   sh e2e/running-cockpit/start-blueprints.sh build
   sh e2e/running-cockpit/start-blueprints.sh start user-task
   for amount in 1000 2000 3000; do
     curl "http://localhost:8081/loan-approval/api/loan-requests/start?applicant=Jane%20Doe&amount=$amount"; echo
   done
   ```

   Log in as `jane`. "All tasks" and "Cases" show the loans, with the columns of the blueprint, and
   a click on a task opens the form of the blueprint. A user who switches on mails in the
   notification settings gets them in Mailpit, http://localhost:8025. The other two blueprints have the same workflow module id, so only one runs
   at a time. Stop it, then start the next one:

   ```bash
   sh e2e/running-cockpit/start-blueprints.sh stop
   sh e2e/running-cockpit/start-blueprints.sh start workflow-details
   ```

   `header-extension` adds a button to the header. A blueprint keeps its loans in memory, so after
   a restart it does not know the rows of an earlier run any more. Start new loans then.

6. Stop everything, and start again with empty data. `down -v` removes the volumes: the user
   tasks, the cases, the settings of the users and the packages in the local registry.

   ```bash
   sh business-cockpit-ui/e2e/running-cockpit/start-blueprints.sh stop
   docker rm -f acme-cockpit-ui
   # stop the backend with Ctrl+C in its terminal
   cd business-cockpit-backend
   docker compose down -v
   ```

   To start again, begin at step 1. Step 2 publishes the packages again, because the registry is
   empty now.

## Running the end-to-end tests against a running cockpit

The end-to-end tests run against the simulator of this repository by default. With
`BC_COCKPIT_URL`, the specs that test the parts of the workflow modules run against a running
cockpit backend instead, with the blueprints and the three test modules as workflow modules:
`e2e/module-loading.spec.ts`, `e2e/extension-points.spec.ts`, `e2e/module-columns.spec.ts` and
the specs in `e2e/running-cockpit/`. Start the backend, its services and the nginx image as in
[Trying it by hand](#trying-it-by-hand), steps 1 to 3. Then:

```bash
sh e2e/running-cockpit/start-blueprints.sh build   # once: clones and builds the blueprints
node scripts/build-conformance.mjs                 # once: the conformance modules of the kit
BC_COCKPIT_URL=http://localhost:8080 npx playwright test --project chromium
```

What changes against the simulator:

- The user logs in at Keycloak with the test users above.
- The reports to the BPMS API carry the user of the profile `local`, `local` with the password
  `local`. `BPMS_API_USERNAME` and `BPMS_API_PASSWORD` set others.
- `e2e/running-cockpit/module-server.ts` serves the built test modules on port 8077
  (`BC_MODULE_SERVER_PORT`), and the test modules register with its address. The cockpit forwards
  `/wm/<id>/` there.
- The BPMS API cannot remove a module. So a test that would remove one registers it again with a
  group nobody has.
- A run starts with no user tasks and no cases, as the simulator does. The cockpit has no API for
  this, so the run empties them in the MongoDB of the `docker-compose.yaml`, with `docker exec`
  into `business-cockpit-backend-mongo-1` (`BC_MONGODB_CONTAINER`). Never point it at a cockpit
  whose data you want to keep.

The three blueprint applications share the workflow module id `loan-approval`. So the tests start
them one after the other on port 8081, and stop each one afterwards. The other specs need the
controls of the simulator, for example a million rows or a second user without a login form, and
run against the simulator only.

## Measurements

[MEASUREMENTS.md](MEASUREMENTS.md) holds two experiments beyond the checklist: cells of the list
drawn by a workflow module in React, Vue and Angular, and what loading the parts of a module costs
in this cockpit. Their probes lie in `e2e/probes/` and leave the cockpit unchanged. Run them with
`npm run probe:cells` and `npm run probe:loading`.
