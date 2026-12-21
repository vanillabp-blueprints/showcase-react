# ACME Business Cockpit: user interface

This repository holds the user interface of the ACME Business Cockpit and the libraries that the
workflow modules use: the types, the module kit, the module host and the theme. It is one npm
repository with npm workspaces. It needs Node 24 or newer, and no Java.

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

## Running against a running cockpit with the blueprints

The test `EXT-058` runs the user interface against a running backend, with the Business Cockpit
blueprints as workflow modules. Start the backend, its services and the nginx image as the
`README.md` of the backend repository says. Then:

```bash
sh e2e/running-cockpit/start-blueprints.sh build   # once: clones and builds the blueprints
node scripts/build-conformance.mjs                 # once: the conformance modules of the kit
BC_COCKPIT_URL=http://localhost:8080 npx playwright test e2e/running-cockpit --project chromium
```

The three blueprint applications share the workflow module id `loan-approval`. So the test starts
them one after the other on port 8081, and stops each one afterwards. Without `BC_COCKPIT_URL` the
test is skipped.
