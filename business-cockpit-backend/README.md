# ACME Business Cockpit backend

The backend of the ACME Business Cockpit. It is a Spring Boot application on top of the library
`io.vanillabp.businesscockpit:business-cockpit` 1.0.0. The library brings the services, the
storage, the GUI API, the BPMS API and the proxy to the workflow modules. This repository adds what
only the application knows: who may log in, who sees what, and where the user interface runs.

It has two Maven modules:

- `types` builds the types jar `com.acme:business-cockpit-ui-types` for the workflow modules. It
  holds the values of `ui-uri-type` this user interface understands, as Java constants.
- `application` is the runnable cockpit.

Build it with Maven 3.9. Maven 3.10 is not supported yet.

1. [Starting it on your machine](#starting-it-on-your-machine)<br>
   Start the services and the backend alone.
2. [The test users](#the-test-users)<br>
   Who can log in, and with which groups.
3. [Developing the user interface](#developing-the-user-interface)<br>
   Let the backend pass the user interface to its dev server.
4. [The local npm registry](#the-local-npm-registry)<br>
   What the registry of the compose file holds.
5. [The order of the builds](#the-order-of-the-builds)<br>
   Which repository is built first, and why.
6. [The types jar](#the-types-jar)<br>
   The Java constants for the workflow modules.
7. [The image of the user interface](#the-image-of-the-user-interface)<br>
   How the nginx image and the backend work together.
8. [The configuration of a deployment](#the-configuration-of-a-deployment)<br>
   The environment variables a deployment sets.
9. [Behind an ingress](#behind-an-ingress)<br>
   Which forwarded headers the backend trusts.

## Starting it on your machine

To try the whole cockpit by hand, with the user interface and demo data from a blueprint
application, follow
[Trying it by hand](../business-cockpit-ui/README.md#trying-it-by-hand) in the README of the UI
repository. The steps below start the backend alone.

1. Start the services: `docker compose up -d`. This starts MongoDB as a replica set, Mailpit for the
   notification e-mails (http://localhost:8025), Keycloak for the login (http://localhost:8180)
   and the local npm registry Verdaccio (http://localhost:4873). Nothing has to be typed by hand
   afterwards.
2. Publish the packages of the user interface into the local registry, in the UI repository:
   `npm ci && npm run publish:snapshot` in `../business-cockpit-ui`.
3. Build the image of the user interface there and start it on port 8090, see
   [The image of the user interface](#the-image-of-the-user-interface).
4. Build this repository: `mvn verify`.
5. Start the application with the profile `local`:
   `java -jar application/target/business-cockpit-application-0.1.0-SNAPSHOT.jar --spring.profiles.active=local`

The values in `application-local.yaml` are for a developer's machine only. The application listens
on http://localhost:8080. `/actuator/health` answers without a login. Every other page sends you to
the login of Keycloak, where you log in as one of the test users below.

The cockpit reads no Kafka, so it needs no system property `workerId`.

## The test users

`keycloak/realm.json` brings these users. Each logs in with its own name as the password, for
example `jane` with the password `jane`. They are for a developer's machine only.

| User      | Groups                                              | What it is for                                                     |
|-----------|-----------------------------------------------------|--------------------------------------------------------------------|
| `visitor` | none                                                | sees no workflow module that names groups                          |
| `officer` | `LOAN_OFFICERS`                                     | the loan officer of the earlier blueprints                         |
| `jane`    | `LOAN_OFFICERS`, `RISK_ASSESSMENT`, `LOAN_APPROVAL` | works in the header extension, the user task and the case details  |
| `mary`    | `LOAN_APPROVAL_USERS`                               | the user of the loan approvals                                     |
| `john`    | `CUSTOMER_SERVICE`                                  | sees the test modules of the user interface                        |

The groups decide which user tasks and cases a user sees, and which workflow modules. So when a
workflow module names other groups, add a test user with these groups to `keycloak/realm.json`. The
end-to-end tests of the user interface use the same users.

Keycloak imports the realm at the first start of its container only. To import a changed realm,
start a new container: `docker compose up -d --force-recreate keycloak`.

## Developing the user interface

With the profile `ui-dev-server`, the backend passes every path it does not answer itself to the
dev server of the user interface. So you work against the real backend: its login, its GUI API and
its proxy to the workflow modules.

1. Start the services and build this repository as above.
2. Start the application with both profiles:
   `java -jar application/target/business-cockpit-application-0.1.0-SNAPSHOT.jar --spring.profiles.active=local,ui-dev-server`,
   or `mvn -pl application spring-boot:run -Dspring-boot.run.profiles=local,ui-dev-server`.
3. Start the dev server in the UI repository: `npm run dev` in `../business-cockpit-ui`.
4. Open the address of the backend, http://localhost:8080, never the one of the dev server.

The dev server listens on http://127.0.0.1:5173, the address in `application-ui-dev-server.yaml`.
The backend names `127.0.0.1` and not `localhost`, because Node.js may listen on the IPv6 address
`::1` only, while Java tries `127.0.0.1` first. The backend forwards no WebSocket, so the hot reload
of the dev server talks to port 5173 directly. If a change does not show, reload the page.

Without the profile `ui-dev-server`, the same route goes to the nginx image of the user interface,
at the address of `user-interface.uri`.

## The local npm registry

The organisation has no npm registry of its own yet. So `docker compose up` starts Verdaccio on
http://localhost:4873. It keeps the packages of the scope `@acme` and passes every other package
through from npmjs.com. Anybody may publish to it without a login, which is safe only because it
runs on a developer's machine. Nobody may unpublish, so a snapshot stays and the next one gets a
higher counter. `docker compose down -v` empties it.

## The order of the builds

Each step needs the one before:

1. A release of the Business Cockpit library. Its jars carry the OpenAPI files of the GUI API.
2. The user interface, built with npm in `../business-cockpit-ui`. It needs the OpenAPI files from
   the jars of the cockpit, and it publishes the npm package `@acme/bc-types`.
3. This repository. The module `types` reads `ui-uri-types.json` of `@acme/bc-types` from the npm
   registry, and the module `application` is built after it.
4. The workflow modules take the types jar.

If the types were part of the build of the cockpit, the builds would form a circle. If they were
part of the build of the user interface, the npm-only UI repository would need Java. So they are
built here.

The types build reads the types library from the registry only, never from the folder of the UI
repository. The property `bc-types.registry` names the registry. Its default is the local registry,
so a developer needs no property. For `ui.version` `0.1.0-SNAPSHOT` it takes the version of the
dist-tag `snapshot`. A new version of the user interface comes in with a new value of `ui.version`
in `pom.xml`.

## The types jar

The module `types` builds `com.acme:business-cockpit-ui-types` in the version of this backend. It
holds one class, `com.acme.cockpit.ui.UiUriTypes`, with one constant per value of `ui-uri-type` the
user interface understands, `EXTERNAL` included. A workflow module takes the types jar of the
cockpit it reports to, and names the value with the constant, for example
`UiUriTypes.ES_MODULES`, in its configuration or its code instead of typing the string.

The list comes from `ui-uri-types.json` of `@acme/bc-types` in the version `ui.version`. The class
is written at every build, never by hand. No constant points to VanillaBP, because VanillaBP has no
names for these values.

## The image of the user interface

In a deployment, the user interface runs in an nginx image of its own, built in the UI repository:

```bash
npm run build
docker build -t acme/business-cockpit-ui:<version> -f nginx/Dockerfile .
```

The browser talks to this backend only. The backend answers its own paths, the GUI API, the login
and `/wm/`, and passes every other path to the nginx at `USER_INTERFACE_URI`. So the files of the
user interface sit behind the login like everything else, and only the files below `/assets/` are
open. The nginx serves files and forwards nothing. It answers every path that is no file with
`index.html`, the shell of the single-page application, and sends the shell with
`Cache-Control: no-cache`.

On a developer's machine, start the image with `docker run -p 8090:80 acme/business-cockpit-ui:<version>`.
The profile `local` names http://127.0.0.1:8090.

## The configuration of a deployment

A real deployment sets these environment variables. None of their values belongs into this
repository.

| Variable                    | What it is                                                                                  |
|-----------------------------|---------------------------------------------------------------------------------------------|
| `MONGODB_URI`               | the address of MongoDB, with user and password                                              |
| `COCKPIT_URI`               | the address under which the users reach the cockpit                                         |
| `COCKPIT_JWT_KEY`           | the key the login cookie is signed with, 32 bytes in base64: `openssl rand -base64 32`      |
| `BPMS_API_USERNAME`         | the user the workflow modules report with                                                   |
| `BPMS_API_PASSWORD`         | its password, with the id of its encoder, for example `{bcrypt}$2a$10$...`                  |
| `ACTUATOR_USERNAME`         | the user of operations for the actuator endpoints but the health                            |
| `ACTUATOR_PASSWORD`         | its password                                                                                |
| `KEYCLOAK_URL`              | the address of Keycloak, where the cockpit reads the users and their groups                 |
| `KEYCLOAK_CLIENT_SECRET`    | the secret of the client the users log in with                                              |
| `KEYCLOAK_DIRECTORY_SECRET` | the secret of the client `business-cockpit-directory`                                       |
| `USER_INTERFACE_URI`        | the address of the nginx image of the user interface                                        |
| `MAIL_HOST`, `MAIL_PORT`    | the mail server for the notification e-mails; the port is 25 when it is not set             |
| `MAIL_FROM`                 | the sender of the notification e-mails                                                      |

The platform asks `/actuator/health/liveness` and `/actuator/health/readiness`. Readiness includes
MongoDB, liveness does not.

## Behind an ingress

`application.yaml` sets none of the two keys below, because they depend on the deployment. Set them
when an ingress or a load balancer sits in front of the cockpit.

- `server.forward-headers-strategy`: the cockpit builds its own addresses, the redirect address of
  the login and the start page after the logout, from the `X-Forwarded-*` headers of the ingress.
  Take `native`; on Kubernetes Spring Boot chooses it by itself. Tomcat then accepts these headers
  only from the addresses of `server.tomcat.remoteip.internal-proxies`, by default the private
  networks.
- `spring.cloud.gateway.server.webmvc.trusted-proxies`: without it, the proxy of the cockpit removes
  every `X-Forwarded-*` header before it passes a request to a workflow module below `/wm/<id>/`.
  Set it to a Java regular expression for the addresses of the ingress only, for example
  `10\.0\.0\.5|10\.0\.0\.6`. The ingress must overwrite the `X-Forwarded-*` headers a browser
  sends, not add to them.

Never set `trusted-proxies` to `.*`. The cockpit would then trust the headers of every client, and
a client could send `X-Forwarded-Prefix: /wm/other-module`. A workflow module never derives its id
from `X-Forwarded-Prefix`: it knows its id from its own configuration. The wiki page
[Connecting a workflow module](https://github.com/vanillabp/business-cockpit/wiki/Connecting-a-workflow-module)
says what a module receives in each case.
