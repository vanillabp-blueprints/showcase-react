# Result of "How you know it is done"

Run: 2026-12-22, against the backend of `business-cockpit-backend` with `docker compose up` and the
profile `local` on http://localhost:8080, the user interface in nginx on port 8090, and the
Business Cockpit blueprints as workflow modules. In this run the official image
`nginx:1.30.9-alpine` served the user interface, with `nginx/default.conf` and `packages/ui/dist`
mounted, because BuildKit, the default builder of Docker, did not work on the machine.

The image itself was built on 2026-12-23 with the classic builder of Docker
(`DOCKER_BUILDKIT=0 sh plan/checks/S74.sh`). It built without a change, and the 5 tests of
`nginx/nginx-image.test.mjs` passed against it. The run against the running cockpit was repeated the
same day with this image, and with the backend on Spring Boot 4.2.1: 70 of 70 passed.

Command against the running cockpit:
`BC_COCKPIT_URL=http://localhost:8080 npx playwright test --project chromium`, 70 of 70 passed:

| Spec file                                    | Tests | Result |
|----------------------------------------------|-------|--------|
| `e2e/module-loading.spec.ts`                 | 36    | passed |
| `e2e/module-columns.spec.ts`                 | 16    | passed |
| `e2e/extension-points.spec.ts`               | 10    | passed |
| `e2e/running-cockpit/blueprints.spec.ts`     | 5     | passed |
| `e2e/running-cockpit/live-and-claim.spec.ts` | 3     | passed |

Tried once against the running cockpit and kept on the simulator: `e2e/task-page.spec.ts` and
`e2e/case-page.spec.ts`, 29 of 33 passed. The four others expect what only the simulator answers:
the login address without Keycloak (NAV-004), the short title `Cockpit` (WP-001), the first name as
the short name of a person (ACT-019), and a second user logged in without the login form (WP-014).

## The checks

- 1. Every item has a test that names its id, and every test passes: passed against the simulator. `sh plan/checks/S77.sh`: every id of `plan/ids.txt` is named, 409 tests passed, 6 skipped (the specs of the running cockpit without `BC_COCKPIT_URL`), and 4 broke because a second Playwright run of mine emptied `test-results/` meanwhile (CUST-005, DS-004, DS-007, LIVE-010). Run alone afterwards, all four passed.
- 2. The lists show rows with the columns of the modules: passed against the running cockpit. The row of the user task blueprint shows the columns of its list part (EXT-058), and `e2e/module-columns.spec.ts` passed with the three test modules.
- 3. The page of a user task loads, lays out the areas and shows the data: passed against the running cockpit, the page of the user task blueprint (EXT-058) and the areas of the test modules (EXT-056, TF-027 on the simulator).
- 4. A change that somebody else makes shows without a reload: passed against the running cockpit, LIVE-002 in `e2e/running-cockpit/live-and-claim.spec.ts` (a change reported by the module updates the open row, marked as changed, without a reload).
- 5. Claiming and unclaiming work, and the row shows it: passed against the running cockpit, ACT-001 and ACT-003 in `e2e/running-cockpit/live-and-claim.spec.ts`.
- 6. Paging, sorting and searching, also over business data, and a filtered list after a live update: passed. The full-text search over reported business data and the filter after a live update ran against the running cockpit (SRCH-001, LIVE-018); paging and sorting ran against the simulator (SRCH-0xx, `e2e/paging.spec.ts`, `e2e/search.spec.ts`) and every list of the backend answers in its integration test `ListsIT`.
- 7. 30,000 rows of four modules within the heap limit, also on closed tasks, smooth scrolling: passed against the simulator (SRCH-010 to SRCH-032 in `e2e/paging.spec.ts`), not run against the running cockpit, because it needs 30,000 reports through the BPMS API.
- 8. A user task of `uiUriType` `EXTERNAL` opens in a tab of its own: passed, TF-019 against the running cockpit and the simulator.
- 9. The dev shell shows the page of a module as the cockpit does: passed with the three test modules in the dev shells (DS-001 to DS-028, `e2e/dev-shell.spec.ts`), not with a blueprint module.
- 10. Parts in two frameworks other than the cockpit's side by side, and data entries without their framework: passed against the running cockpit (EXT-029, EXT-031, EXT-034).
- 11. The backend serves the user interface the way `Q-HOSTING` chose (`behind`): passed. The backend passed every path of the user interface to the nginx on port 8090, and `UserInterfaceRouteIT` passed.
- 12. `docker compose up` and the profile `local` start a cockpit, and the integration tests pass: passed. `sh plan/checks/mvn.sh verify`: 31 of 32 integration tests passed at the first run; `NotificationMailIT` waited longer than its 30 seconds for the mail on the busy machine and passed when run alone.
- 13. The conformance test of the VanillaBP kit passes against the simulator and the running cockpit: passed, EXT-040 against the simulator and EXT-058 "the conformance test passes with serve.mjs serving the modules" against the running cockpit (kit `1.0.0`, three modules).

## Asked for in this run as well

- The prefix of the web component names: passed against the running cockpit. EXT-044 refuses names without the prefix of their module, and every web component of the user task blueprint starts with `loan-approval-` (`blueprints.spec.ts`, "EXT-044 EXT-045 ...").
- A module loads only once: passed against the running cockpit. EXT-045 with ten parts asked at once, EXT-046, and the blueprint: a second task of the same kind fetches no file of the module again.
- A new `buildVersion` loads again: passed against the running cockpit, EXT-048 and EXT-049.
