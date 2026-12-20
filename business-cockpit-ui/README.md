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
   `node scripts/set-version.mjs <version>`.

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
