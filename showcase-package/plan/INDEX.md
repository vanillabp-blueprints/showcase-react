# Plan

Job: loan service "showcase" (loan-approval and loan-maintenance), Spring Boot 4.1.x, Vue 3.5 parts for the existing Business Cockpit, BPMS camunda7 for build and tests (camunda8, operaton, cibseven configured), JPA with H2
Started: 2026-11-27
Profiles: camunda7
Read: AGENTS.md of the organisation and blueprints.yaml (2026-11-27), AGENTS.md of every taken blueprint (each story reads those it needs)
Order: nobody knows the frequency, order of the file for special cases; stories 1 to 10 form the simplest path split along the business (LOW risk, below 10,000.00 EUR, no partner bank, customer signs at once)

## Structure

Taken from module-process-driver (base chain: module-process-driver, module-simulator, module-single) with module-multi for two workflow modules and module-interaction for their messages. Root: showcase-package/. Base package com.acme.bank, groupId com.acme.bank.

    application/                                       depends on both workflow modules, the adapters, the BPMS adapter, the cockpit adapter
    loan-approval/gui-api/client/
    loan-approval/gui-api/server/
    loan-approval/workflow-module/
    loan-approval/test-driver/
    loan-approval/ui/                                  Vue parts of the module with dev shell
    loan-maintenance/gui-api/client/
    loan-maintenance/gui-api/server/
    loan-maintenance/workflow-module/
    loan-maintenance/test-driver/
    loan-maintenance/ui/                               Vue parts of the module with dev shell
    interaction-api/                                   the interface both workflow modules share (module-interaction), nothing else
    audit/                                             the revision entity of Hibernate Envers and the reader of the history, which both workflow modules share (one per persistence unit)
    external-systems/core-banking/port/
    external-systems/core-banking/core-banking-api/client/
    external-systems/core-banking/core-banking-api/server/
    external-systems/core-banking/core-banking-adapter/
    external-systems/credit-rating/port/
    external-systems/credit-rating/credit-agency-api/client/
    external-systems/credit-rating/credit-agency-api/server/
    external-systems/credit-rating/credit-agency-adapter/
    external-systems/partner-offer/port/
    external-systems/partner-offer/partner-bank-api/client/
    external-systems/partner-offer/partner-bank-api/server/
    external-systems/partner-offer/partner-bank-adapter/
    external-systems/e-signature/port/
    external-systems/e-signature/e-signature-api/client/
    external-systems/e-signature/e-signature-api/server/
    external-systems/e-signature/e-signature-adapter/
    external-systems/correspondence/port/
    external-systems/correspondence/correspondence-api/client/
    external-systems/correspondence/correspondence-api/server/
    external-systems/correspondence/correspondence-adapter/
    external-systems/interest-rates/treasury-api/client/
    external-systems/interest-rates/treasury-api/server/
    simulator/api/client/
    simulator/api/server/
    simulator/application/

The UI projects `loan-approval/ui` and `loan-maintenance/ui` are npm projects (not Maven modules of their own beyond the UI jar that the application serves, as cockpit-user-task-application shows).

## Rules for every story

- The BPMN models in `showcase-package/bpmn/` are the full models and stay unchanged. The project copies live below `<module>/workflow-module/src/main/resources/<module-id>/processes/<adapter-id>/` and receive the engine attributes; business content (names, order, decisions, events) stays.
- A decision whose value is missing takes the path that spends nothing and commits to nothing (requirement section 4).
- Every acceptance criterion AC-xx has a test whose name or display name contains the id. `skills/testing/SKILL.md` and `skills/code-review/SKILL.md` apply.
- Never name a story id in code, tests or texts of the application.
- Tests that start an application, a container or a BPMS use `io.vanillabp.integration.test.utils.SuppressOutputExtension` from `io.vanillabp:test-utils` (scope `test`, no version, the BOM manages it). Write `@ExtendWith(SuppressOutputExtension.class)` and `@SuppressOutputExtension.SuppressBackgroundOutput` above `@SpringBootTest`, in that order. Never write an own copy of the extension.
- UI parts: Vue 3.5, `@acme/bc-module-kit`, `@acme/bc-theme` custom properties, text per language (en, de). Each part is shown in the dev shell and has a Playwright or unit test.

## Blueprints

| Blueprint | Taken | Reason |
|-----------|-------|--------|
| module-single | no | `module-structure`: module-multi taken (its base chain still gives the layout) |
| module-multi | yes | two workflow modules in one application |
| module-standalone | no | `module-structure`: module-multi taken |
| module-interaction | yes | loan-maintenance and loan-approval talk by two business messages (requirement 10) |
| module-packaging | no | the application builds its modules from sources, not from dependencies only |
| module-bpms-migration | no | no migration of the engine |
| module-idle-application | no | no concern in the requirement |
| module-simulator | yes | requirement 13: every surrounding system replaceable by a simulated one |
| module-under-load | no | requirement 14 gives volumes, but load measurement is left out (appendix 17) |
| module-process-driver | yes | demo scenarios of 13.4 |
| persistence-mongodb | no | `aggregate-storage`: JPA is enough |
| persistence-custom | no | `aggregate-storage`: JPA is enough |
| persistence-parallel-branches | yes | parallel Check document tasks and partner offers write the aggregate |
| persistence-liquibase | no | `schema-migration`: not required, H2 schema by Hibernate (ASK-004) |
| persistence-flyway | no | `schema-migration`: not required (ASK-004) |
| persistence-audited-aggregate | yes | history of changes with who and when (section 4, AC-52) |
| persistence-active-record | no | not applicable on Spring Boot |
| bpmn-service-task | yes | many automatic steps with ports to surrounding systems |
| bpmn-user-task | yes | user tasks (base of cockpit-user-task-backend) |
| bpmn-async-task | yes | send and receive tasks which complete later |
| bpmn-message-correlation | yes | messages to running workflows (agency, signature, partner, advisor changed) |
| bpmn-message-start | yes | credit check and portfolio review start by message |
| bpmn-bpms-initiated-start | no | the timer start is covered by bpmn-timer-start-event |
| bpmn-timer-start-event | yes | monthly start of the portfolio review |
| bpmn-timer | yes | timers with business durations |
| bpmn-signals | yes | interest rates published (signal) |
| bpmn-workflow-ended | yes | statuses at end events and the end of cases |
| bpmn-boundary-events | yes | advisor changed, reminders and deadlines |
| bpmn-error-escalation | yes | documents missing error, very large loan escalation |
| bpmn-gateways | yes | decisions with default flows |
| bpmn-business-rule-task | yes | risk class and overdraft limit as decision tables |
| bpmn-call-activity-decomposition | yes | document check shares the aggregate of the loan request |
| bpmn-call-activity-reuse | no | the credit check is started by message and has its own case and aggregate, not a call activity |
| bpmn-multi-instance-task | yes | Check document, Send contract copy |
| bpmn-multi-instance-subprocess | yes | Get partner offer, Review loan |
| bpmn-versioning | no | engine versioning keeps running cases on their model; no special code (ASK-005) |
| bpmn-aggregate-decoupling | no | no concern in the requirement |
| bpmn-history-and-diagram | yes | Process part of the case page |
| bpmn-adhoc-subprocess | no | left out in appendix 17 |
| bpmn-process-sections | yes | sections with statuses (document check, assess risk) |
| cockpit-user-task-backend | yes | tasks in the cockpit |
| cockpit-user-task-frontend | yes | forms in Vue |
| cockpit-user-task-application | yes | the application serves the UI jars of the modules (`cockpit-ui-delivery`) |
| cockpit-user-task-bundle | no | `cockpit-ui-delivery`: cockpit-user-task-application taken |
| cockpit-user-task-application-proxy | no | `cockpit-ui-delivery`: cockpit-user-task-application taken |
| cockpit-workflow-details-backend | yes | case pages and columns |
| cockpit-workflow-details-frontend | yes | case pages in Vue |
| cockpit-workflow-details-application | no | the application of this job is built from the layout, not copied |
| cockpit-header-extension-backend | yes | header buttons |
| cockpit-header-extension-frontend | yes | header buttons in Vue |
| cockpit-header-extension-application | no | the application of this job is built from the layout |
| cockpit-process-view-frontend | yes | Process part with bpmn-js, in Vue |
| cockpit-process-driver-frontend | yes, as a pattern | only React exists, built in Vue for the process driver page |
| cockpit-usertasks-in-the-application | yes | several Check document tasks open at once |
| cockpit-organizing-usertasks | yes | candidate groups, due dates, notifications per task |
| showcase-standalone | no | status planned |

## Stories

| Id | Title | Status | Check command |
|----|-------|--------|---------------|
| S01 | The service starts, connects to the cockpit and a user of the test groups logs in | done | `sh plan/checks/S01.sh` |
| S02 | An advisor requests a loan with the header button and sees the case in the cockpit | done | `sh plan/checks/S02.sh` |
| S03 | The advisor calls the customer and confirms | done | `sh plan/checks/S03.sh` |
| S04 | The back office checks the documents of a loan request | done | `sh plan/checks/S04.sh` |
| S05 | The credit check is a case of its own and reports a score to the loan request | done | `sh plan/checks/S05.sh` |
| S06 | The risk class is decided by a decision table and a LOW loan goes on without assessment | done | `sh plan/checks/S06.sh` |
| S07 | Treasury publishes interest rates and the loan request gets its offer | done | `sh plan/checks/S07.sh` |
| S08 | The customer signs the contract | done | `sh plan/checks/S08.sh` |
| S09 | The back office checks the contract and the copies are sent | done | `sh plan/checks/S09.sh` |
| S10 | The loan is paid out after the withdrawal period and entered in the register of loan-maintenance | done | `sh plan/checks/S10.sh` |
| S11 | The advisor cannot reach the customer | done | `sh plan/checks/S11.sh` |
| S12 | A team lead hands the case to another advisor | done | `sh plan/checks/S12.sh` |
| S13 | Missing or rejected documents are requested, registered and rechecked | done | `sh plan/checks/S13.sh` |
| S14 | The agency does not answer and the risk team rates the customer manually | done | `sh plan/checks/S14.sh` |
| S15 | A loan request with a low score is rejected with a letter | done | `sh plan/checks/S15.sh` |
| S16 | The risk team assesses medium and high risk loans | done | `sh plan/checks/S16.sh` |
| S17 | The head of lending is told about a very large loan | done | `sh plan/checks/S17.sh` |
| S18 | An approver approves or rejects, with four eyes | done | `sh plan/checks/S18.sh` |
| S19 | A very large loan needs partner banks that offer in parallel | done | `sh plan/checks/S19.sh` |
| S20 | A partner bank is reminded and a missing answer is recorded | done | `sh plan/checks/S20.sh` |
| S21 | The customer declines or does not answer and the offer expires | done | `sh plan/checks/S21.sh` |
| S22 | The advisor withdraws a loan request at any time before payout | done | `sh plan/checks/S22.sh` |
| S23 | An advisor requests an overdraft and the limit is set or rejected | done | `sh plan/checks/S23.sh` |
| S24 | A risk manager starts a portfolio review, or it starts every month | done | `sh plan/checks/S24.sh` |
| S25 | Every selected loan is reviewed with a fresh credit check and loans at risk are assessed | done | `sh plan/checks/S25.sh` |
| S26 | The case page of a loan request shows everything and its process | done | `sh plan/checks/S26.sh` |
| S27 | Every change of a case is recorded and shown on the page | done | `sh plan/checks/S27.sh` |
| S28 | Overdraft, credit check and portfolio review have their case pages and columns | done | `sh plan/checks/S28.sh` |
| S29 | Everything is available in German | done | `sh plan/checks/S29.sh` |
| S30 | Search finds by phone number, drafts stay private and earlier workers may still read tasks | done | `sh plan/checks/S30.sh` |
| S31 | A tester brings a new loan request to any demo point with one action | done | `sh plan/checks/S31.sh` |
| S32 | The service runs end to end and is documented | done | `sh plan/checks/S32.sh` |
