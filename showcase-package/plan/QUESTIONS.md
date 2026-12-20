## ASK-001 The test users of PROMPT.md and of requirement section 3 differ

Story: S01
Date: 2026-11-27
Default taken: `business-cockpit-backend/keycloak/realm.json` keeps every group and every user it had (`jane`, `joe`, `mary`, `clerk`, `officer`, `visitor`, the groups `LOAN_APPROVAL_*` and so on) and adds the six groups of requirement section 3 (`ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS`, `RISK_MANAGERS`). The users `alice`, `erin`, `lea`, `bob`, `carol`, `dave` and `john` exist in PROMPT.md with the old groups (`LOAN_APPROVAL_REQUEST_LOAN` ...) and in the requirement with the new ones; they get the groups of the requirement, `john` none. `frank` and `grace` are new.
Why this default: the acceptance criteria and the access groups of the modules are written in the groups of the requirement, and the requirement says that `john` sees nothing. A user name cannot have two sets of groups.
Answer: open

## ASK-002 The Maven group id and the base package

Story: S01
Date: 2026-11-27
Default taken: group id `com.acme.bank`, version `0.1.0-SNAPSHOT`, packages `com.acme.bank.loanapproval` and `com.acme.bank.loanmaintenance` (the plan names them).
Why this default: the plan names base package and group id.
Answer: open

## ASK-003 The package `@acme/bc-theme` ships without `src/tokens.css`

Story: S01
Date: 2026-11-27
Default taken: the dev shell package `@acme/bc-dev-shell-vue` imports `@acme/bc-theme/src/tokens.css`, but the published `@acme/bc-theme@0.1.0-SNAPSHOT` lists only `dist` under `files`, so a dev server cannot start. The cockpit was not changed (a republish needs an unpublish, which was refused). The `vite.config.ts` of both UI projects maps the import to `business-cockpit-ui/packages/bc-theme/src/tokens.css` of the checkout next to this project (or to `BC_THEME_TOKENS`) as long as the installed package has no such file. Fix in the cockpit: `"files": ["dist", "src"]` in `packages/bc-theme/package.json`, publish again, and delete the mapping.
Why this default: the dev shells have to start, and the cockpit is not part of this job.
Answer: open

## ASK-004 The port of the application

Story: S01
Date: 2026-11-27
Default taken: the application listens on 8090, the simulator on 8079. The cockpit has 8080, so the workflow modules tell it their address `http://localhost:8090/<module id>`.
Why this default: 8080 belongs to the cockpit that runs beside the application.
Answer: open

## ASK-005 One README for the package and for the service

Story: S01
Date: 2026-11-27
Default taken: the service README (how to start, how to log in, the dev shells) stands on top of `README.md`, above the text which describes the package. The later stories add the demo scenarios there.
Why this default: the job says the README of the service is `README.md`, and the file existed already.
Answer: open

## ASK-006 Ports and adapters without operations, and parts of the modules

Story: S01
Date: 2026-11-27
Default taken: every port of `external-systems` is an interface without methods (except core banking, which reads a customer), every adapter wires itself with the generated client and implements what its port offers, and the simulator plays the systems whose operations a step calls. The operations come with the story which first needs them. The only part of each module for the cockpit is the dev shell page "Process driver", which brings a case to the state `MODULE_READY` ("the module answers"). The empty models have a start and an end event; the end events carry no business name.
Why this default: the story says "nothing in the modules which only a later story uses".
Answer: open

## ASK-007 The BPMS profiles other than camunda7 are configured, not tested

Story: S01
Date: 2026-11-27
Default taken: `application-camunda8.yaml`, `application-operaton.yaml` and `application-cibseven.yaml` come from the blueprint. For camunda8 the address of the cluster (`rest-address`) stays `http://localhost:8080`, which is the address of the cockpit in development; point it at the cluster for a manual test.
Why this default: the build and the tests use only camunda7 (PROMPT.md).
Answer: open

## ASK-008 Who may request a loan, checked by the module?

Story: S02, changed in S03
Date: 2026-11-27
Default taken: the module checks it. `POST /loan-approval/api/loan-requests`, the lookup of a customer and every endpoint of the form "Call customer" answer 403 to everybody who is not a member of `ADVISORS`. The module asks the official GUI API of the cockpit who sent the request (`GET /app/current-user`, with the cookie of the request, which the library of the client hands on) and reads the groups from the answer. The user of the answer is the requester of the loan request, whatever the field `requestedBy` of the form says.
Why this default: the open item of S02. A button which only the advisors see is no protection, because anybody can call the endpoint.
Answer: open

## ASK-009 The "Call customer" task: what is there and what comes later

Story: S02, changed in S03
Date: 2026-11-27
Default taken: S03 gave the task its title (en, de), the assignee (the advisor of the case), the candidate group `ADVISORS`, the due date (one day after the request), the notification `USER_CONFIG`, the columns and the form with **Save** and **Customer confirmed**. The buttons "Not reached" (S11) and "Customer withdraws" (S22), the title "Call ... again, attempt N" and the follow-up date come with the stories named. The column "risk class" of the task list comes with the risk class (S06). After "Customer confirmed" the process ends at its temporary end, and the case is ended in the cockpit; its status stays "Requested" until a later story changes it.
Why this default: the story names exactly these parts.
Answer: open

## ASK-010 The UI of the modules is served by the application

Story: S02, changed in S03
Date: 2026-11-27
Default taken: each module has a Maven module `ui` (`loan-approval/ui`, `loan-maintenance/ui`) which runs `npm run build` and packs `dist/micro-frontends` below `META-INF/resources/<module id>/` of a JAR. The application takes both JARs at runtime and Spring Boot serves them, so `/loan-approval/bc-manifest.json` answers 200 and the real cockpit loads it below `/wm/loan-approval/` (proven by `UserInterfaceIT`). `loan-maintenance` has no part yet, so its manifest has no entry. The Maven build needs Node.js and the installed packages of the cockpit (`node_modules`); `-Dui.skip=true` builds without them.
Why this default: blueprint `cockpit-user-task-application` (the application serves the UI JAR) and the open item of S02. A manifest without entries is the answer of a module which brings nothing, and the cockpit does not have to treat a missing file as an error.
Answer: open

## ASK-011 Who is the initiator of a report

Story: S02, changed in S03
Date: 2026-11-27
Default taken: `initiator-source: by-application`. The aggregate keeps the user who caused the latest change (`lastActionBy`): the requester when the loan is requested, the advisor who completes "Call customer". Every report of the case and of a task names this user as its initiator, so the cockpit does not notify the requester about the call (AC-03).
Why this default: AC-03 and the blueprint `cockpit-organizing-usertasks`.
Answer: open

## ASK-012 The amount in the case list is a text per language

Story: S02
Date: 2026-11-27
Default taken: the amount and the status of a loan request go into the details of the case as `{en, de}` texts, such as "25,000.00 EUR" and "25.000,00 EUR", and the columns have the type `i18n`. A column of this kind sorts and filters by that text, not by the number.
Why this default: requirement 4 says the cockpit shows amounts with a thousands separator in the language of the user, and the cockpit has no money column.
Answer: open

## ASK-013 Nobody is known without the address of the cockpit

Story: S03
Date: 2026-11-27
Default taken: when the application does not set `spring.http.serviceclient.official-gui-api.base-url`, or the cockpit does not answer, the module knows nobody and answers 403 to every call which needs a group. The module does not let a call pass because it could not ask. `application-local.yaml` sets the address of the cockpit on 8080, and the dev shell tests point it at the simulator.
Why this default: a rule that protects something must fail closed. The blueprint `cockpit-user-task-backend` lets a form complete without the check when no address is set, which is right for a check of convenience (who took the task), not for a check of rights.
Answer: open

## ASK-014 The process driver plays the user of the dev shell

Story: S03
Date: 2026-11-27
Default taken: the driver calls the API of the module with the cookie of the user who works in the dev shell (or, in Java, with a cookie the caller names). The states `LOAN_REQUESTED` and `CALL_CUSTOMER_CONFIRMED` need an advisor, so the dev shell user has to be `alice` or `erin`. A state which needs another user, which later stories add, will log that user in at the simulated cockpit.
Why this default: the module asks the cockpit who calls, and the driver does not log anybody in. The first state needs one advisor only.
Answer: open

## ASK-015 Any advisor may complete the call, also without taking it over in the cockpit

Story: S03
Date: 2026-11-27
Default taken: the form answers for every member of `ADVISORS`. It does not ask the cockpit whether another user took the task over, so the answer 409 of the blueprint `cockpit-user-task-backend` is not given.
Why this default: requirement 11.2 says any advisor may take the call over. The check whether somebody else took it needs the task list of the cockpit and gives the advisors a rule the requirement does not name.
Answer: open

## ASK-016 Only advisors read the form of "Call customer"

Story: S03
Date: 2026-11-27
Default taken: the endpoints of the form, also the one which reads it, answer 403 to everybody who is not an advisor, also for a task which is done. Somebody who worked on a task and left the group reads it only when story S30 (people who worked on a task may read it later) is built.
Why this default: S30 owns that rule.
Answer: open

## ASK-017 Everybody who sees a loan request may list which documents wait for a check

Story: S04
Date: 2026-11-27
Default taken: `GET .../check-documents` (the open tasks "Check document" of a loan request, with their ids) answers every member of the five groups which see a loan request (`ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS`). The forms of the tasks (read, save, complete) answer only `BACK_OFFICE`.
Why this default: the process driver plays an advisor and has to see that the tasks are open, and the list holds nothing the case page does not show (document type and archive reference). Requirement 11.2 names `BACK_OFFICE` for working on the task, not for knowing that it exists.
Answer: open

## ASK-018 The result of a document check is written when the last task of the round is complete

Story: S04
Date: 2026-11-27
Default taken: a clerk's decision stays in the row of its task. The documents of the loan request get their decision, and the result "documents complete" is computed, by the transaction which completes the last open task of the round. That transaction locks the loan request first, so clerks who complete at the same moment pass one after the other. "Documents complete" means every document of the round is accepted and every required type (requirement 6) has an accepted document, also one accepted in an earlier round. A rejected document is not checked again, a new document replaces it.
Why this default: requirement 6 says "every checked document is accepted and every required document type is there" and "a document that was accepted once stays accepted". It does not say what a rejected document of an earlier round means for the next check, and a rejected document which could never be accepted again would make the check fail for ever.
Answer: open

## ASK-019 The status is reported to the cockpit when the call is confirmed

Story: S04
Date: 2026-11-27
Default taken: the cockpit adapter reports a case when it starts and when it ends. For a status that changes in between, `Workflow.caseChanged` asks the cockpit adapter for a report (`BusinessCockpitService.aggregateChanged`), after the transaction is committed. Every later story that sets a status calls it.
Why this default: the requirement shows the status in the case list during the whole case.
Answer: open

## ASK-020 The document check ends at a temporary end in both directions

Story: S04
Date: 2026-11-27
Default taken: until the next steps exist, the model copy has a second temporary end `End_DocumentsMissingTemporary` behind the boundary error event "Documents missing", next to the first one `End_Temporary` behind the call activity. The requirement says the next steps (request the missing documents, credit check) come with their own slices; the process ends the normal way there for now.
Why this default: without the boundary event an error end event which nobody catches ends the called process and lets the call activity go on as if all were fine on Camunda 7.
Answer: open


## ASK-021 The agency calls the bank at an address the application is told, and the bank asks for no key

Story: S05
Date: 2026-11-27
Default taken: the callback of the credit agency (`POST /callbacks/credit-agency/`, generated from `credit-agency-callback.yaml`) is a controller of the credit agency adapter. The address the agency gets in every request is the key `credit-agency.callback-url` (the profile `local` names `http://localhost:8090/callbacks/credit-agency/`, the profile `real` the variable `CREDIT_AGENCY_CALLBACK_URL`). The bank checks no key and no signature of the agency on this address, because the OpenAPI file names none for the callback. The API key of the request (`X-Api-Key`) is not sent yet either.
Why this default: the file `credit-agency.yaml` says only that the agency calls the address of the request. How the bank trusts the caller (network, key, mutual TLS) is an operations decision.
Answer: open

## ASK-022 The first answer of the agency counts, a later one with another score is ignored

Story: S05
Date: 2026-11-27
Default taken: the credit check takes the score of the first answer which names it. Any later answer for the same credit check, also one with another score, is answered with 204 and changes nothing. The agency finds a credit check by the bank's number or by its own reference (the OpenAPI file allows both): an answer which names a reference the bank does not know is answered with 404.
Why this default: requirement 4 says a repeated message changes nothing the second time and 7 says a late agency answer is ignored. A corrected score is not mentioned. A changed score would change a risk class after the decision was taken.
Answer: open

## ASK-023 After the credit check the loan request ends at a temporary end

Story: S05
Date: 2026-11-27
Default taken: the project copy of the loan request ends at `End_Temporary` after "Credit check finished", as it did after the document check. The risk class and the next steps come with their own stories. The loan request keeps the status `Credit check` and holds the score (`creditScore`, `creditScoreReceivedAt`).
Why this default: the model of the requirement goes on with "Determine risk class", which has no story yet. An end event is the only way to keep a model which starts and ends.
Answer: open

## ASK-024 The case page and the list columns of the credit check come with the story for the case pages

Story: S05
Date: 2026-11-27
Default taken: the module reports the credit check to the cockpit with a title in both languages, the groups `RISK_TEAM` and `RISK_MANAGERS`, and the details `customer`, `askedFor`, `status` (both languages) and `score`. The Vue part (columns of the case list, the case page) is not written here. The cockpit lists a credit check without columns of this module until then.
Why this default: the case list columns and the case page of a credit check are named in the goal of the story "Overdraft, credit check and portfolio review have their case pages and columns".
Answer: open

## ASK-025 The simulated agency answers 300 ms after the request and gives an unknown customer the score 500

Story: S05
Date: 2026-11-27
Default taken: the simulated agency takes the request with 202 and calls the bank back after `simulator.credit-agency.answer-delay` (300 ms). It calls again after `retry-delay` (1 s, five calls at most) while the bank answers something other than 2xx or 404. A customer number the table of requirement 13.2 does not list gets the score 500. The module keeps a message for 10 minutes (`message-time-to-live`), so an answer which comes while the process is still on its way to the wait is not lost. The process driver gets no new state: the credit check of the demo customer ends in a moment and no demo scenario of 13.4 stops there.
Why this default: "answers at once" has to be an answer after the request is taken, not inside the request, because the real agency answers by a call of its own.
Answer: open

## ASK-026 A technical task "Record risk class" follows the decision table

Story: S06
Date: 2026-11-27
Default taken: the project copy of the model has a service task "Record risk class" between "Determine risk class" and "Risk class?". The decision table writes its class into the process variable `riskClass`, and the task hands it to the application, which keeps it on the loan request (and shows it in the cockpit). The model in `bpmn/` has no such task.
Why this default: the aggregate has to know the class (column "Risk class", later steps, interest rate), and the LOW path has no task of its own behind the gateway where the class could be handed over.
Answer: open

## ASK-027 A missing score is REJECT, and "Risk class?" takes reject as its default flow

Story: S06
Date: 2026-11-27
Default taken: a loan request without a score reads as the score 0, which the table rejects. The table has a last rule without conditions (REJECT), and the gateway "Risk class?" has the flow "reject" as default flow, so a class nobody expected also commits to nothing. The conditions of "low" and "medium or high" name the classes.
Why this default: requirement 4, a missing value takes the path which spends nothing and commits to nothing.
Answer: open

## ASK-028 After the risk class the model has temporary ends

Story: S06
Date: 2026-11-27
Default taken: LOW goes through "Gw_J1" to the temporary end `End_Temporary`. MEDIUM or HIGH and REJECT end at `End_RiskAssessmentTemporary` and `End_RejectionTemporary`. Status stays "Credit check". The later stories replace the ends with "Assess risk", "Send rejection letter" and the steps after the join.
Why this default: the stories after this one carry the rest of the model.
Answer: open

## ASK-029 The table tests ask the Camunda 7 engine, and the amounts are doubles

Story: S06
Date: 2026-11-27
Default taken: AC-16 evaluates the deployed table with the decision service of the embedded Camunda 7 engine (48 cases: each cell at both edges of its score range and both edges of its amount range, amounts from 0.01 to 1,000,000.00), so `RiskClassIT` compiles only with the profile camunda7. The DMN files exist for all four engines (the Camunda 8 one with FEEL types, not run: no cluster). The amount reaches the table as a double (`amountInEuro`), the score as an int; both are declared in `loan-approval.yaml`.
Why this default: a decision table is about numbers and the adapter asks for a declaration; the check runs on camunda7.
Answer: open

## ASK-030 The column "Risk class" is added to the task list, not to the case list

Story: S06
Date: 2026-11-27
Default taken: the column "Risk class" (Risikoklasse, empty until known) is a column of the task list of a loan request. The case list gets no such column, although the case reports the class in its details as well.
Why this default: the order was "task list columns"; the case list columns named in the requirement are fixed in 11.1 of the story for case pages.
Answer: open

## ASK-031 The call of treasury is not checked for its token

Story: S07
Date: 2026-11-27
Default taken: `POST /api/interest-rates/publications` takes every caller. The scope `rates.publish` and the answer 401 of `treasury.yaml` are not implemented, because this service has no login of its own for systems (the cockpit logs in people only).
Why this default: a token check needs an identity provider for systems, which no requirement names. Anybody who can reach the endpoint can publish rates, so the endpoint must not be reachable from outside the bank until a check exists.
Answer: open

## ASK-032 A technical task "Await interest rates" sets the status before the wait

Story: S07
Date: 2026-11-27
Default taken: the project copy of the model has a service task "Await interest rates" between "Gw_J2" and the catch event "Interest rates published". It sets the status `Waiting for interest rates` and reports the case to the cockpit. The model in `bpmn/` has no such task. A signal catch event cannot run code of the application.
Why this default: requirement 5.7 asks for the status while the case waits for the publication, as in ASK-026.
Answer: open

## ASK-033 A loan without a rate stops the process, and a publication is priced inside its own transaction

Story: S07
Date: 2026-11-27
Default taken: "Prepare loan offer" reads the latest publication. A publication is valid only if every risk class LOW, MEDIUM and HIGH has bands for 12 to 120 months without gaps and overlaps (400 otherwise), so a rate is always found. A loan request which still finds none (no publication, a term outside 12 to 120) throws an `IllegalStateException`, so the task fails and somebody looks, instead of an offer without a rate. The signal runs the waiting loan requests inside the transaction of the publication on Camunda 7 (embedded engine). A publication with 200 waiting loans is one transaction, and one failing loan makes treasury see a 500 and send again.
Why this default: requirement 4 says a missing value takes the path which spends nothing, and an offer without a rate would commit the bank. Volumes (200 loans a day) stay far below the point where one transaction is a problem.
Answer: open

## ASK-034 "Partner share needed? yes" ends the case for now, and no process driver state was added

Story: S07
Date: 2026-11-27
Default taken: the gateway says yes from 100,000.00 EUR on and leads to the temporary end `End_PartnerOffersTemporary`. A loan of that amount is never LOW, so no test reaches it yet: it is covered by a unit test of the aggregate only. The process driver got no state for "waiting for interest rates" (it cannot play the clerk, ASK-014), and the story has no Vue part: the status shows in the cockpit's case list through the details that already exist.
Why this default: the story for very large loans brings the partner offers; the one with the risk assessment brings the way there.
Answer: open

## ASK-035 The simulated treasury publishes on request, from the test API

Story: S07
Date: 2026-11-27
Default taken: `GET /simulator/test-api/treasury/publications?bankUrl=&publicationId=&rateShift=` makes the simulated treasury publish the six example rates of requirement 5.5 (plus `rateShift`) with the generated client. `bankUrl` defaults to `simulator.treasury.bank-url` (`http://localhost:8090/api`). It never publishes by itself at 10:00. A publication with a known id is ignored by the bank and answered 204.
Why this default: a demo or test decides when the rates come, as with "answer-again" of the agency.
Answer: open

## ASK-036 The simulated signer is picked by the e-mail address of the signer

Story: S08
Date: 2026-11-28
Default taken: the simulated e-signature service gets the name, the e-mail address and the language of the signer, and nothing else about the customer. It reads the behaviour of requirement 13.2 from the e-mail address the simulated core banking gives each test customer: `jack.nosign@...` declines, `jim.avoidance@...` never answers, every other address signs half a second after the contract arrived (`simulator.e-signature.answer-delay`). The simulated service reports in the zone Europe/Vienna.
Why this default: the requirement says a simulated system picks its behaviour from the data it gets, and the e-mail address is the one value of the contract which differs per customer and is not a free text of the advisor.
Answer: open

## ASK-037 All durations are properties of one record, and a step adds its own when it is built

Story: S08
Date: 2026-11-28
Default taken: `LoanApprovalProperties` (keys below `loan-approval`) is the one place of the durations of the business rules. It has the promised answer (5 days), the call (1 day), the check of a document (2 days) and now the time the offer is valid (`offer-valid-for`, 14 days; the envelope expires then and the timer "14 days" fires). The durations of the steps which do not exist yet (14 days for missing documents, 2 days for the agency, 3 days for partner banks, the withdrawal period, the payout run, the monthly start) are added to the same record by the story which builds the step, so no property exists which nothing reads. The tests shorten them in `src/test/resources/application.yaml` (`offer-valid-for: PT20S`).
Why this default: a key nobody reads would pretend a duration is configurable. The record has one place and one default per duration.
Answer: open

## ASK-038 A customer who declines, and an offer which expires, end nothing yet

Story: S08
Date: 2026-11-28
Default taken: the callback takes a `DECLINED` event, answers 204, writes it to the log and changes nothing. The model has the timer branch "14 days" (it reads `offerExpiry` of the aggregate) which leads to a temporary end event of its own, without voiding the envelope and without the letter. The branch "Contract declined" is not in the model yet. The status stays `Waiting for signature`.
Why this default: the steps which follow a decline and an expiry (status `Customer declined`, voiding, the letter `OFFER_EXPIRED`) belong to their own story. The timer branch is in the model already, because an event-based gateway needs two branches and the 14 days are the one duration of this step.
Answer: open

## ASK-039 The status is "Checking contract" as soon as the customer signs

Story: S08
Date: 2026-11-28
Default taken: the callback sets the status `Checking contract` (Vertrag wird geprüft) when it takes the signature, and the case goes to a temporary end event until the user task "Check contract" is built. The signing date is kept as `contractSignedAt`, the moment the e-signature service reports, with its offset; `signingDate()` is the date in that offset. The service reports in Vienna time, so the date is the date in Vienna.
Why this default: requirement 5.7 says `Checking contract` while the task is open; that is the next thing which happens. The status table has no status for "signed, nobody looks yet".
Answer: open

## ASK-040 The reference of a contract is the number of the loan request plus `-CONTRACT-1`

Story: S08
Date: 2026-11-28
Default taken: the document reference sent to the e-signature service is `<loan request number>-CONTRACT-1` (the example of the API file). A report of the service finds the loan request by that reference. It does not look for the envelope id, because the service may report before the transaction which sent the contract stored the id. The envelope id has to match when the loan request knows one. The number after `CONTRACT-` is always 1: one contract per loan request.
Why this default: the credit check works the same way (the bank's own reference is the number of the case), and a report which arrives too early is answered 404 and never repeated by the service.
Answer: open

## ASK-041 The callback of the e-signature service is not protected

Story: S08
Date: 2026-11-28
Default taken: `POST /callbacks/e-signature/` takes every caller, as the callback of the credit agency does (ASK-016). The contract of `e-signature.yaml` names no signature or key for the callback. An unknown envelope is answered 404, a repeated event 204. A report for a loan request which no longer waits (the timer ended it) is taken and the signing date is written, but the process does not go on.
Why this default: nothing in the requirement says how the e-signature service proves who it is. The endpoint must not be reachable from outside the bank until a check exists.
Answer: open

## ASK-042 The correspondence port names the templates and the recipient, and hides the answers 200, 202, 400 and 404

Story: S08
Date: 2026-11-28
Default taken: `Correspondence.send(Letter)` returns the letter id and does not tell new from repeated (the service answers both with the same body). A recipient the service does not know (404) is an `UnknownRecipientException`, a letter it refuses (400, for example data its template needs) an `IllegalArgumentException` with the detail of the problem. Everything else (503) reaches the caller as it is, so a service task fails and is tried again. The attachments are Base64 text in the API and bytes in the port. The simulated service knows the eight test customers, the three partner banks and the three mailboxes, and demands `data.reason` for `LOAN_REJECTED`, the only rule the API file shows.
Why this default: the module should not know HTTP status codes. All letters of the bank go through this port, so the stories which send letters add no second way.
Answer: open

## ASK-043 The copy of the contract is the contract as the service made it, and the partner bank gets it in English

Story: S09
Date: 2026-11-28
Default taken: the attachment `contract.pdf` of a `CONTRACT_COPY` letter is the PDF the service makes of the loan request (the one sent for signing), because the e-signature API of the requirement has no way to fetch the signed document. The letter to the customer is in the preferred language of the customer. The letter to a partner bank is in English, since no partner bank has a language in the requirement. The data of the letter is the number of the loan request, as the example of `correspondence.yaml` shows.
Why this default: nothing in the requirement says which document goes into a copy or in which language a partner bank is written to.
Answer: open

## ASK-044 The number of a copy is the number of its letter reference

Story: S09
Date: 2026-11-28
Default taken: the reference of the letter is `<loan request number>-CONTRACT_COPY-1` for the customer and `-2` for the partner bank, as the example of `correspondence.yaml` has it. A second delivery of the task sends no letter again, since the correspondence service sends a reference once. The recipients (`CUSTOMER`, then `PARTNER_BANK` when `partnerBankId` of the loan request is set) are the loop of the multi-instance task and are declared aggregate values.
Why this default: the reference makes the step safe to repeat without a flag of its own, and the customer comes first as the requirement says.
Answer: open

## ASK-045 "Check contract" has no way to reject the contract

Story: S09
Date: 2026-11-28
Default taken: the form has the two required checkboxes and "Complete", and nothing else, as 11.3 says. A clerk who finds a wrong signature or a missing page cannot say so in the task: the task stays open, and the clerk talks to the advisor. The bank can still decide what happens to such a contract, since the process has no branch for it.
Why this default: the model and the form of the requirement have no rejection of the contract. Adding one would invent a path the business never described.
Answer: open

## ASK-046 After the copies the case ends in a temporary end until the withdrawal period is built

Story: S09
Date: 2026-11-28
Default taken: "Send contract copy" is followed by the temporary end event `End_Temporary` (it moved from the signature to after the copies). The status stays `Checking contract` until the step for the withdrawal period sets `Withdrawal period`. The status is not set to anything between the end of the check and the copies.
Why this default: the status table gives `Withdrawal period` for the time after "Send contract copy", and that step does not exist yet.
Answer: open

## ASK-047 The withdrawal period counts from the moment of the signing, in exact durations

Story: S10
Date: 2026-11-28
Default taken: "Withdrawal period over" is the moment the customer signed plus 14 days, or plus 28 days for a loan of 10,000.00 EUR or more (`loan-approval.withdrawal-period` and `loan-approval.large-loan-withdrawal-period`). A loan of 9,999.99 EUR signed on 1 December at 10:15 leaves the withdrawal period on 15 December at 10:15, and goes out with the next payout run after that moment. A loan without an amount counts as small.
Why this default: the requirement says "D + 14 days" and does not say whether the day of the signing counts as a whole or the withdrawal ends at midnight. A duration from the moment is the simplest reading, and tests and demos can set it in seconds.
Answer: open

## ASK-048 Two technical steps in front of the timers, and the payout run is computed from the cron

Story: S10
Date: 2026-11-28
Default taken: the project copies of the model got `Await withdrawal period` and `Await payout run` (service tasks, as `Await interest rates` before). They set the status (`Withdrawal period`, `Waiting for payout`) and the moment the next timer reads. The payout run is the next time after "now" in the cron of `loan-approval.payout-run-cron` (default `0 0 16 * * MON-FRI`, time zone `loan-approval.payout-run-zone`, default Europe/Vienna), written to the loan request as `payoutRunAt`. The timer "Next payout run" is a point in time and not a repeating timer.
Why this default: an intermediate catch event of Camunda 7 knows no cycle timer, and the status and the moment have to be set by someone at the moment the loan request starts to wait. Public holidays are no working days of the cron: the requirement names none.
Answer: open

## ASK-049 The two modules share one small JAR, `interaction-api`

Story: S10
Date: 2026-11-28
Default taken: "Register loan for portfolio review" calls the interface `PaidOutLoans` of the new root module `interaction-api` (package `com.acme.bank.interaction`, with the record `PaidOutLoan`). `loan-maintenance` implements it (`LoanRegister`), `loan-approval` calls it from its step. The call runs in the transaction of the step, so the loan is in the register exactly when the step is committed. No message crosses, as the story says; the second message of requirement 10 (credit check of the portfolio review) belongs to a later story. The tests of `loan-approval` run the real module `loan-maintenance` beside it (test scope), so the register entry is proven and not stubbed. The structure of the plan got one line for the JAR.
Why this default: module-interaction wants an interface in a JAR both modules know and nothing else. The layout of the plan had no such JAR.
Answer: open

## ASK-050 Status Paid out is set by the registering step, and the payout goes to the first current account

Story: S10
Date: 2026-11-28
Default taken: the status `Paid out` is set in "Register loan for portfolio review", the last step before the end event, because the process ends at several temporary end events and a notification at the end could not tell them apart. The cockpit gets the loan account number as the key `loanAccountNumber` in the details of the case, once the loan is paid out. The payout goes to `customerCurrentAccount`, the first current account of the customer. The payout date of the register is the day of `paidOutAt` as core banking reports it, in the offset core banking uses.
Why this default: the requirement gives no more than "first current account" and "status Paid out at the end".
Answer: open

## ASK-051 A loan enters the register with its score as the last known score, off the watch list

Story: S10
Date: 2026-11-28
Default taken: the entry has the fields of 9.1 (loan account number, loan request number, customer number and name, amount, term, payout date, score at payout, date of the last review, last known score, on the watch list). The date of the last review is empty and the last known score is the score at payout until a review finds another. A loan is not on the watch list when it enters. The register has no page and no API for people yet; the case pages of the portfolio review come with its stories.
Why this default: 9.1 lists the fields and says nothing about their first values.
Answer: open

## ASK-052 The follow-up date counts in the time of the bank, and a Saturday call comes back on Monday

Story: S11
Date: 2026-11-28
Default taken: "the next working day at 09:00" is computed in the time zone `loan-approval.payout-run-zone` (default Europe/Vienna), Monday to Friday, public holidays are no exception (the requirement names none). A call on Friday, Saturday or Sunday comes back on Monday at 09:00. The hour 09:00 is part of the code, not a property.
Why this default: the requirement does not name a zone, and the payout run already has one. The property keeps its name; its description now says it is the time of the bank's business day.
Answer: open

## ASK-053 The letter PLEASE_CALL_US goes out with the third attempt, in the language of the customer

Story: S11
Date: 2026-11-28
Default taken: the letter is sent in the same transaction as the third "Not reached", to the customer, in the preferred language, with the reference `<loan request number>-PLEASE_CALL_US` and the data `loanRequestNumber`. A fourth or fifth attempt sends nothing. If the correspondence service refuses the letter, the attempt is not counted and the advisor sees an error.
Why this default: 11.3 says "after the third attempt that did not reach the customer". A reference per loan request makes "once" a property of the correspondence service, so a repeated call of the step cannot send twice.
Answer: open

## ASK-054 "Not reached" has no limit and does not wait for the follow-up date

Story: S11
Date: 2026-11-28
Default taken: the advisor may press "Not reached" again at once, also before the follow-up date, because the cockpit only hides the task. Every press counts as an attempt. No attempt number ends the case.
Why this default: the requirement says "The task stays open" and sets no maximum or minimum time between attempts.
Answer: open


## ASK-055 The new advisor is typed as a user name, and the module checks no membership of ADVISORS

Story: S12
Date: 2026-11-28
Default taken: "Change advisor" asks for the user name of the new advisor in a text field. The module refuses an empty name and the name of the advisor the case has already (400, codes MISSING and SAME). It does not check that the name belongs to a member of `ADVISORS`: neither the official GUI API (it can only find users by a search text) nor the simulated cockpit lists the members of a group.
Why this default: requirement 11.5 says "choose a member of ADVISORS" but the cockpit gives the module no list of a group. A search field over the user search of the cockpit, which also checks the group, can replace the text field once the cockpit offers that.
Answer: open

## ASK-056 The new "Call customer" starts with an empty form

Story: S12
Date: 2026-11-28
Default taken: when the advisor is changed while "Call customer" is open, the process ends the old task and opens a new one with an empty form: the attempts counted so far, the draft of the checkbox and the follow-up date are not carried over. The letter `PLEASE_CALL_US` is still sent once for the loan request, because its reference names the loan request. The due date of the new task stays one day after the request. The old task row stays with the flag "canceled".
Why this default: 11.5 says the task "moves to the new advisor" and AC-06 says "the old task is closed, a new task is assigned"; it names no data to carry over.
Answer: open

## ASK-057 "Change advisor" is possible until the loan is paid out, without an open call it changes the advisor only

Story: S12
Date: 2026-11-28
Default taken: the action is offered and accepted while the loan request is not paid out. If "Call customer" is not open, only the advisor of the case changes (case list and page), no task is touched and the message "Advisor changed" is not sent. After the payout the module answers 409 and the page says the case has ended and loads it again.
Why this default: the table of 11.5 says "open" for the case and moves the task only "if Call customer is open". The case ends with the payout today; the stories of withdrawal and rejection end it otherwise and use the same rule.
Answer: open

## ASK-058 The first case page has the parts Information and Actions

Story: S12
Date: 2026-11-28
Default taken: the page of a loan request is the web component of the area `all` and, for a cockpit with areas, `information` (number, customer with number and phone, advisor, amount, term, purpose, status, promised answer date, score and risk class once known) and `actions` ("Change advisor" for team leads, a note if the user has no action). The open tasks, the process and the list of changes of 11.5 follow with the stories of the case page. Everybody who sees a loan request in the cockpit may read it (`ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS`).
Why this default: the story brings the first version of the page; later stories add what 11.5 lists.
Answer: open

## ASK-059 The letter for missing documents carries the types, the rejected documents with their reasons and the deadline

Story: S13
Date: 2026-11-28
Default taken: `MISSING_DOCUMENTS_REQUESTED` has the reference `<loan request number>-MISSING_DOCUMENTS_REQUESTED-<round>`, where the round is the number of finished document checks, so a round sends one letter even if the task is delivered twice and every new round sends a new one. Its data: `loanRequestNumber`, `missingDocumentTypes` (the required types without an accepted document), `rejectedDocuments` (each with `documentType`, `archiveReference`, `reason` and, if the clerk wrote one, `note`; only documents whose type is still missing) and `deadline` (the day). The wording belongs to the correspondence service. `LOAN_REQUEST_CLOSED_INCOMPLETE` has the reference `<number>-LOAN_REQUEST_CLOSED_INCOMPLETE` and carries `loanRequestNumber`.
Why this default: 5.2 says the letter names the missing document types and the reasons, and the simulated service accepts any data; a letter per round is what a second rejection needs.
Answer: open

## ASK-060 The deadline of 14 days counts from the letter and is the property `loan-approval.missing-documents-within`

Story: S13
Date: 2026-11-28
Default taken: the moment (letter time plus 14 days) is written to the loan request (`documentsDeadlineAt`) when the letter is sent, and the timer "14 days" reads it as `${documentsDeadline}`, like the other timers. The tests use PT20S. New documents registered before the deadline end the wait (the event-based gateway drops the timer) and every round which asks again gets a new deadline of its own. A registration which arrives at the very moment the timer fires is refused by the BPMS, nothing is stored, and the user sees an error and tries again (then the case is closed: 409).
Why this default: 5.2 names no unit or source; the pattern of the withdrawal period and the offer expiry is the same.
Answer: open

## ASK-061 "Register missing documents" takes rows of type and archive reference, for advisors and the back office only

Story: S13
Date: 2026-11-28
Default taken: the action is offered and accepted for `ADVISORS` and `BACK_OFFICE` (team leads do not get it, 11.5 lists only those two) while the status is `Waiting for documents`. The module refuses (400, field `documents`) no rows (`MISSING`), a row without type or reference (`INCOMPLETE`), and an archive reference that is twice in the rows or the case has already (`DUPLICATE`). Any other status answers 409 and the page loads the case again. The module does not look into the document archive. The case page also lists all documents with the result of their check, because the clerk and the advisor need it to see what to ask for.
Why this default: 11.5 says "add rows of document type and archive reference"; checking a reference needs the archive, which the requirement does not mention.
Answer: open

## ASK-062 A closed case (Incomplete) has no actions at all

Story: S13
Date: 2026-11-28
Default taken: status `Incomplete` ends the case: `Aggregate.isOpen()` is false, "Change advisor" is not offered and answers 409, and the case page shows no action. The process driver has no state "waiting for missing documents" yet: a clerk has to reject a document to reach it, and the driver plays one user only (ASK-014), so that state comes with the story of all demo scenarios.
Why this default: 5.7 says `Incomplete` is the end of the case, and 4 says an ended case shows its final status and nothing more to do.
Answer: open

## ASK-063 The 2 days of the credit check count from "Ask credit agency" and are the property `loan-approval.agency-answer-within`

Story: S14
Date: 2026-11-28
Default taken: the moment (time the agency was asked plus 2 days) is written to the credit check (`agencyDeadlineAt`) when the agency is asked, and the timer "2 days" reads it as `${agencyDeadline}` (Camunda 8: `=agencyDeadline`), like the other timers of the model. The tests use PT8S. A credit check which was asked again by a second delivery of the task keeps its first moment.
Why this default: 7 says "2 days after Ask credit agency"; the pattern of the offer expiry and the deadline for missing documents is the same.
Answer: open

## ASK-064 An agency answer after the 2 days is answered 204 and ignored, also if it comes while the rating is open or after it

Story: S14
Date: 2026-11-28
Default taken: once the status is no longer `Waiting for agency` (`Manual rating` or `Finished`), the callback of the agency changes nothing and is answered with 204, so the agency stops retrying. The score stays the one the risk analyst entered. An answer which arrives at the very moment the timer fires is refused by the BPMS in the same way as in ASK-060 and the agency retries.
Why this default: 7 says "A late agency answer is ignored", and an answer with an error code would only make the agency call again.
Answer: open

## ASK-065 "Rate customer manually" is for `RISK_TEAM` only, the cockpit always notifies (`FORCE`), and the case page of a credit check is read by `RISK_TEAM` and `RISK_MANAGERS`

Story: S14
Date: 2026-11-28
Default taken: the endpoints of the form answer 403 to everybody who is not in `RISK_TEAM` (also `RISK_MANAGERS`), as 11.2 names only that group. "Notification always" is `NotificationDelivery.FORCE`. The task is due one day after it opened (`loan-approval.rate-manually-within`). The case page of a credit check is open to `RISK_TEAM` and `RISK_MANAGERS`, the two groups which see credit checks in the case list.
Why this default: 11.2 and 11.5; the cockpit library has no value `ALWAYS`, `FORCE` is the one which overrides the user's setting.
Answer: open

## ASK-066 The score of "Rate customer manually" is checked by the module: whole number from 0 to 1000, source required

Story: S14
Date: 2026-11-28
Default taken: a missing score is `score: MISSING`, a score below 0 or above 1000 is `score: OUT_OF_RANGE`, an empty or blank source is `source: MISSING` (all 400 with the list of the wrong fields, the task stays open). The text of the source has no length limit and is stored stripped. The credit check keeps the score, `scoreSource` (`AGENCY` or `MANUAL`), the source text and the user (`ratedBy`).
Why this default: 11.3 names the two rules and no limit for the text.
Answer: open

## ASK-067 The task "Rate customer manually" shows the kind of case which asked as a localized text, the case list of a credit check keeps the number

Story: S14
Date: 2026-11-28
Default taken: the details of the task carry `customer` and `askedFor` (`Loan request` / `Kreditantrag`, `Overdraft request` / `Überziehungsrahmen`, `Portfolio review` / `Portfolioprüfung`), as the columns of 11.2 name them. The details of the case keep `askedFor` as the number of the asking case, which the case list of a credit check shows until its columns are decided. The German words follow 11.2: the overdraft case is "Überziehungsrahmen" and the portfolio review "Portfolioprüfung" in every German text.
Why this default: 11.2 says "asked for (loan request, overdraft request or portfolio review)" for the task; the case columns belong to the story of the case pages.
Answer: open

## ASK-068 The case page of a credit check has the data and no link to the asking case yet

Story: S14
Date: 2026-11-28
Default taken: the page shows number, customer (name and number), who asked and the number of the asking case, status, agency reference, score, source of the score and who rated by hand, in the areas `all` and `information`, no `actions`. The link to the asking case "if the user may see it" needs the address of a case in the cockpit and the groups of the user, and comes with the story of all case pages. The case list columns of a credit check are left to that story as well.
Why this default: the story names the page, and the link is listed in the later story for the four kinds of case.
Answer: open

## ASK-069 The reason of the rejection letter is derived from the loan request, and the letter has one reference per loan request

Story: S15
Date: 2026-11-28
Default taken: the task "Send rejection letter" gets the reason as the parameter `reason`, which its input mapping reads from `getRejectionReason()` of the aggregate (no process variable). For now the only path that reaches the task is the risk class `REJECT` (also when the table gave nothing), so the reason is always `CREDIT_SCORE_TOO_LOW`. The stories of the approval and of the partner banks bring the other two reasons and extend the getter. The reference of the letter is `<loan request number>-LOAN_REJECTED`, so a task the BPMS delivers twice sends one letter. The letter data carry the loan request number, the amount (`25000.00 EUR`) and the reason.
Why this default: 5.2 names three reasons on one task; the model has one task for all paths and `bpmn/` stays unchanged, so the value must come from the case, not from the path.
Answer: open

## ASK-070 The status Rejected ends the case in the module and is shown as "Rejected" / "Abgelehnt"

Story: S15
Date: 2026-11-28
Default taken: `Rejected` is set by the same task which sends the letter, before the end event "Loan rejected". `isOpen()` of the loan request is false from then on, so the case page offers no action. German text: "Abgelehnt". The case page and the Vue parts needed no change, because they show the localized status they get; a browser test shows both languages.
Why this default: 5.7 gives the status for the end "Loan rejected"; the German word is not in the requirement.
Answer: open

## ASK-071 The decision "Very large loan?" has a default flow "no", and its "yes" flow leads to the join until the escalation is built

Story: S16
Date: 2026-11-28
Default taken: `Gw_VeryLargeLoan` reads `veryLargeLoan` of the aggregate (`isVeryLargeLoan()`, 100,000.00 EUR or more, an amount which is missing counts as not very large) and has the default flow "no". The flow "yes" goes straight to the join in front of "Assess risk", because the escalation throw event, the boundary event and the mail to the head of lending are a later step. The task "Assess risk" opens for a very large loan as for any other.
Why this default: 5.2 names the gateway and its default for a missing value; the escalation is a separate element group, and a throw event without a catcher would add an engine detail nobody tests yet.
Answer: open

## ASK-072 The mail RISK_TEAM_NEW_ASSESSMENT is sent when the task opens, once per loan request, in English

Story: S16
Date: 2026-11-28
Default taken: when the BPMS opens "Assess risk", the module writes one mail to the internal mailbox `RISK_TEAM` through the correspondence port, with the reference `<loan request number>-RISK_TEAM_NEW_ASSESSMENT` (a task which the BPMS delivers twice sends one mail). The data are the loan request number, the customer name, the amount (`4000.00 EUR`) and the risk class. The language is `en`, since a shared mailbox has no preferred language. The cockpit sends no notification for the task: its delivery is `SUPPRESS`.
Why this default: 11.2 asks for the mail on opening and for no cockpit message; it gives no content, no reference and no language.
Answer: open

## ASK-073 The rules of the form "Assess risk" are checked by the module, only RISK_TEAM works on it, the result stays on the task row

Story: S16
Date: 2026-11-28
Default taken: a missing recommendation is `recommendation: MISSING`; a blank comment is `comment: MISSING`, one longer than 1,000 characters is `comment: TOO_LONG`; the collateral is `collateral: MISSING` when the risk class is `HIGH` and the text is blank, and `collateral: TOO_LONG` above 500 characters for any class (all 400 with the list of the wrong fields, the task stays open). Texts are stored stripped, a blank collateral as nothing. The endpoints answer 403 to everybody who is not in `RISK_TEAM` (the risk managers do not assess loans, 11.2). The recommendation, collateral, comment and who completed the task stay on the row of the task; the approval step reads them from there.
Why this default: 11.3 names the rules and the length limits and 4 says what a missing value does; it does not say who else may work on the task.
Answer: open

## ASK-074 After the assessment the loan request goes on as a LOW loan does, and the due date is a property

Story: S16
Date: 2026-11-28
Default taken: the flow out of the section leads to `Gw_J1`, as the story names it, so a completed assessment of a loan below 100,000.00 EUR goes on to wait for the interest rates (the status changes there). The recommendation changes nothing yet: a recommendation `Reject` is handled by the approval step. The two days are the property `loan-approval.assess-risk-within`. The status `Risk assessment` ("Risikobewertung") is set when the task opens.
Why this default: approval is not built; 5.7 gives the status for the section and no German word.
Answer: open

## ASK-075 The mail HEAD_OF_LENDING_VERY_LARGE_LOAN carries the same data as the mail to the risk team and is sent once, in English

Story: S17
Date: 2026-11-28
Default taken: when the escalation of a very large loan reaches "Inform head of lending", the module writes one mail to the internal mailbox `HEAD_OF_LENDING` through the correspondence port, with the reference `<loan request number>-HEAD_OF_LENDING_VERY_LARGE_LOAN` (a task which the BPMS delivers twice sends one mail). The data are the loan request number, the customer name, the amount (`150000.00 EUR`) and the risk class. The language is `en`, as for every shared mailbox. The mail changes neither the status nor any task: the status stays "Risk assessment".
Why this default: 5.2 names the mail and the mailbox and asks only that it goes while "Assess risk" is open; it gives no content, reference or language.
Answer: open

## ASK-076 The escalation has the code `veryLargeLoan`, and the path of the head of lending ends in its own end event

Story: S17
Date: 2026-11-28
Default taken: the throw event "Very large loan" in the section and the non-interrupting boundary event on the section use the same escalation, with the code `veryLargeLoan` (an engine attribute, the business content is the model's). The path "Inform head of lending" leads to the end event "Head of lending informed", which ends only that path: "Assess risk" and the rest of the case go on. The flow "yes" of "Very large loan?" now passes the throw event before the join. The mail is not sent for a loan below 100,000.00 EUR, and a very large loan is always of the risk class HIGH or REJECT in practice, but the module does not depend on it.
Why this default: the engines match throw and catch by the code; the model has none, the requirement says the assessment goes on at the same time.
Answer: open

## ASK-077 Four eyes: the analyst and the requester are excluded in the cockpit and refused by the module

Story: S18
Date: 2026-11-28
Default taken: "the person who assessed the risk" is the user who completed the task "Assess risk" of this loan request, and "the person who requested it" is the user who requested the loan request (`requestedBy`). The details of the task "Approve loan" name both as excluded candidate users, so the cockpit does not offer the task to them. The module enforces the rule itself, for every endpoint of the form: both of them get the form read only (`readOnly: true`, everything shown, a note, no buttons), and "Save" and "Complete" answer 403 and change nothing. Somebody who is not in `APPROVERS` gets 403 on every endpoint, also for reading. The excluded users are fixed when the task opens; the module checks again at each call, with the data of that moment. A user who is both analyst and requester is listed once. A loan request without an assessment (a path the model does not have) excludes only the requester.
Why this default: 11.4 gives the rule and its two effects (not offered, read only, refused) and leaves open who counts as the person who did the assessment, when the list is made, and what a draft does.
Answer: open

## ASK-078 The task "Approve loan" is due at the end of the promised answer date, in the time zone of the bank

Story: S18
Date: 2026-11-28
Default taken: the due date is the promised answer date at 23:59:59 in the time zone of the bank's business day (`loan-approval.payout-run-zone`, default `Europe/Vienna`), sent as a point in time. The notification is forced (`NotificationDelivery.FORCE`): every approver is notified, whatever their settings say. The title names the amount, the customer and the date: "Approve 25,000.00 EUR for Jane Roe by 24 Nov 2026", "25.000,00 EUR für Jane Roe bis 24.11.2026 genehmigen" (English `d MMM yyyy`, German `dd.MM.yyyy`). The columns are those of the other loan request tasks. The status "Waiting for approval" ("Warten auf Genehmigung") is set when the task opens.
Why this default: 11.2 says "due: the promised answer date" and the model has a date, not a point in time; the end of that day is the latest moment which still keeps the promise. The zone is the one the module already uses for business days; the German word is the requirement's title.
Answer: open

## ASK-079 Decision, reason and the letter of the approval step

Story: S18
Date: 2026-11-28
Default taken: a missing decision is `decision: MISSING`; a rejection without a reason (blank counts as none) is `reason: MISSING`; a reason longer than 1,000 characters is `reason: TOO_LONG`, also for an approval (all 400 with the list of the wrong fields, the task stays open). The reason is stripped, a blank one is stored as nothing, and it stays on the row of the task with the decision and who completed it. The letter `LOAN_REJECTED` carries the reason code `NOT_APPROVED` only, not the text of the reason. A recommendation `Reject` of the analyst forces nothing: the approver decides. The form shows the assessment (recommendation, collateral, comment, who) read only.
Why this default: 11.3 names the rules and the length limit; 5.2 and AC-24 name the letter and its code but not what the letter says about the reason, and a free text of an internal approver is not written to the customer.
Answer: open

## ASK-080 A decision which is missing is a rejection, and "Approved?" reads the aggregate

Story: S18
Date: 2026-11-28
Default taken: the flow "yes" of "Approved?" has the condition `approved`, a property of the aggregate which is true only after an approval was completed. The flow "no" is the default flow and leads to "Send rejection letter", so a decision which is missing commits to nothing. The reason of the letter is `NOT_APPROVED` when the approver rejected and stays `CREDIT_SCORE_TOO_LOW` otherwise. The flow out of "Assess risk" now leads to "Approve loan" (it led to the join), the flow "yes" leads to the join "Gw_J1" and from there to "Partner share needed?", as before. A very large loan which was approved still ends at the temporary end of the partner banks until that part exists.
Why this default: the requirement names the gateway and the letter but no rule for a missing value beyond section 4; the full model gives the flows.
Answer: open

## ASK-081 The partner banks are reached through one address, told apart by the reference

Story: S19
Date: 2026-11-28
Default taken: the adapter of the partner offer has one client and one address (`partner-bank.client.base-url`) for all partner banks, and the address the partner banks call is `partner-bank.callback-url`. The reference of a request is the number of the loan request and the id of the partner bank (`LR-2026-000123-PB-NORTH`), which is how the simulator, listening below one path, tells North, South and East apart. The request, the answer and the reminder are the API of `partner-bank.yaml`, the port has the operation `request` and the interface `PartnerAnswers` for the callback. A deployment with an address per partner bank puts a router in front of the one address, or adds a client per bank to the adapter.
Why this default: the contract says every partner bank offers the same API at its own address, but the story needs to prove the section and not a routing of addresses, and the simulator plays all three below one path.
Answer: open

## ASK-082 A technical step keeps the partner banks which are asked

Story: S19
Date: 2026-11-28
Default taken: the flow "yes" of "Partner share needed?" leads to the technical step "Determine partner banks" (as "Record risk class" and "Await interest rates" are technical steps) before "Get partner offer". It keeps the active partner banks in the order of `loan-approval.active-partner-banks` (default `PB-NORTH`, `PB-SOUTH`, `PB-EAST`) on the loan request (`partnerBanksAsked`, read by the section as `partnerBankIds`) and sets the status `Waiting for partner banks` ("Warten auf Partnerbanken"). The list is the order which settles a tie. If no partner bank is active, the section runs zero times and "Offer found?" takes the flow "no". A running loan request keeps its list.
Why this default: the section needs its list on the aggregate before it starts, the status has to be set by some step, and an inactive partner bank must not be asked (5.4).
Answer: open

## ASK-083 The section has the request and the wait only, the timers come with their own story

Story: S19
Date: 2026-11-28
Default taken: the copy of the model has "Request partner offer" and "Wait for partner answer" in "Get partner offer", without the boundary events "2 days" and "3 days", "Remind partner bank" and "Record missing answer". A partner bank which has not answered keeps the section and the case waiting, and the status stays `Waiting for partner banks`. The simulated South already answers after a reminder (`remindPartner`), but nobody reminds it yet. In the tests South answers through the callback, as a partner bank would.
Why this default: the timers, the reminder and the missing answer are the next story; the step 1 of this one says what the first slice of the section is.
Answer: open

## ASK-084 How an answer of a partner bank is taken and judged

Story: S19
Date: 2026-11-28
Default taken: the answer is found by the reference of the request, and its partner reference has to be the one the partner bank gave, or the bank answers 404. The first answer counts: a second one for the same request answers 204 and changes nothing. An offer is judged when it arrives with the day of arrival in the time zone of the bank (`loan-approval.payout-run-zone`): its share has to be exactly half of the amount (to the cent) and `validUntil` at least 30 days after that day; a value which is missing makes it invalid. A refused or invalid offer stays on the row for the case page. "Choose best offer" takes the lowest margin of the valid offers, the first partner bank of the list if two are equal, and writes the chosen id to `partnerBankId` (`partnerOfferFound` false if there is none). The letter then names `NO_PARTNER_BANK`, through the same task "Send rejection letter" as the other rejections.
Why this default: 5.4 gives the two rules for a valid offer and AC-28 the letter; it leaves open when "30 days after it arrived" is counted, which of two equal offers wins and what a repeated or unknown answer does.
Answer: open

## ASK-085 Which run an answer reaches, and how the row is written

Story: S19
Date: 2026-11-28
Default taken: all runs of "Wait for partner answer" wait for the same message, so the receive task keeps its partner bank in the local variable `loan_approval-Partner answered` (an input mapping, which only the engines of the Camunda 7 family need; Camunda 8 gets the subscription from its adapter) and the module correlates the message "Partner answered" with the partner bank as the correlation id. "Request partner offer" locks the loan request until its transaction ends and writes only the row of its partner bank, so an answer which comes at once waits for the row, and a second delivery of the task asks nobody again. The three requests go out in parallel, one per run. The Camunda 8 copy of the model is written and not run.
Why this default: the engine cannot tell the runs apart by the aggregate alone, and the partner bank may answer before the request is committed.
Answer: open

## ASK-086 The waiting times of the two timers are taken once and run from the start of each wait

Story: S20
Date: 2026-11-28
Default taken: "Determine partner banks" stores the two waiting times on the loan request (`loan-approval.partner-reminder-after`, default 2 days, and `loan-approval.partner-answer-within`, default 3 days), and the boundary timers "2 days" and "3 days" read them as ISO-8601 durations. A timer counts from the moment its own run starts waiting, which is the moment right after its request went out. A loan request keeps the times it started with. The tests run them as 6 and 14 seconds, and the test configuration of Camunda 7 lets the job executor sleep until the next timer is due (`sleep-until-something-is-due`), because its polling would fire both timers in one round.
Why this default: 5.4 counts both times "after the request" and the section runs once per partner bank, so a date per loan request would be the same for every bank, while the start of the wait is the request.
Answer: open

## ASK-087 One reminder, and what a late or racing answer does

Story: S20
Date: 2026-11-28
Default taken: "Remind partner bank" calls the partner bank once (the row keeps `remindedAt`; a repeated delivery of the task or an answered bank gets none, and a 409 of the partner bank to a reminder is taken as already answered). "Record missing answer" sets the row to `MISSING`, which ends the run; the row stays for the case page. A later answer gets 409 from the callback of the bank and changes nothing, also if it would be the best offer. A bank which answered in the moment the timer fired keeps its answer. If every partner bank is missing or refused, "Offer found?" takes the flow "no" as before. The simulator got a test API to make a partner bank silent, as the simulated banks of 13.3 would otherwise never miss a deadline.
Why this default: 5.4 says one reminder per partner bank and that a later answer is refused and does not count, and leaves open how a race between the timer and an answer is settled.
Answer: open


## ASK-088 A refusal and a signature count only while the case waits for the customer's answer

Story: S21
Date: 2026-11-28
Default taken: the first answer of the e-signature service counts while the status is `Waiting for signature`: a refusal sets the status `Customer declined` and ends the case, a signature goes on to the check. An event which comes later (the same answer again, a signature after a refusal, an answer after the offer expired) is taken with 204 and changes nothing. The reason the customer gave is logged and not kept. The earlier default that a refusal changes nothing and the case waits for the expiry is gone.
Why this default: requirement 5.2 lets the event "Contract declined" end the case, and 12 says the callback of the service may come twice and late.
Answer: open

## ASK-089 "Send offer expired letter" voids the envelope in the same step

Story: S21
Date: 2026-11-28
Default taken: the model of the business has the timer, the void and the letter in two table rows but one service task "Send offer expired letter" after the timer. That task voids the envelope, sends the letter `OFFER_EXPIRED` (reference `<number>-OFFER_EXPIRED`, data `loanRequestNumber`, language of the customer) and sets the status `Offer expired`. If the service cannot void the envelope because it was answered meanwhile, the task fails and no letter is sent; a repeated delivery of the task voids nothing new and sends one letter.
Why this default: 5.2 says "The envelope is voided" at the timer and has no task of its own for it, and a letter for a signed contract would be wrong.
Answer: open

## ASK-090 Statuses `Customer declined` and `Offer expired` in German

Story: S21
Date: 2026-11-28
Default taken: German texts are `Kunde hat abgelehnt` and `Angebot abgelaufen`. The case counts as ended by its status, as for the other end statuses.
Why this default: the requirement gives the English texts only.
Answer: open

## ASK-091 Who may withdraw, and what a second withdrawal does

Story: S22
Date: 2026-11-28
Default taken: every member of `ADVISORS` or `TEAM_LEADS` may withdraw any open loan request, not only the advisor of the case. The reason is required free text, stripped, at most 1,000 characters. A loan request which is paid out, has ended by any status, or was withdrawn already is refused with 409 ("This loan request can no longer be withdrawn."), an unknown one with 404, a user of another group with 403. The module keeps the reason, the user and the time on the loan request first, locked, sets the status `Withdrawn` at once, so the page and the case list show it, and then tells the process; "Record withdrawal" sets it again and voids the envelope. A button pressed twice withdraws once.
Why this default: 5.6 and section 3 name the two groups and "any open, not paid-out loan request" and say nothing about the advisor of the case or about a second attempt.
Answer: open

## ASK-092 The letters of a withdrawal

Story: S22
Date: 2026-11-28
Default taken: "Confirm withdrawal" sends `WITHDRAWAL_CONFIRMED` to the customer in the language of the customer (reference `<number>-WITHDRAWAL_CONFIRMED-1`) and, if a partner bank was chosen, in English to that partner bank (`...-2`). The data of the letter is the loan request number only: the reason is an internal note and not told to the customer or the bank. A partner bank which was only asked and not chosen gets no letter. A task delivered twice sends each letter once.
Why this default: 5.6 says the partner bank "gets the same letter" and lists no data; the reason is free text which an advisor may have written for the bank's eyes only.
Answer: open

## ASK-093 What a withdrawal leaves running

Story: S22
Date: 2026-11-28
Default taken: "Record withdrawal" voids an open envelope. An envelope the customer signed or declined meanwhile cannot be voided and stays as it is; the withdrawal goes on. The credit check of the loan request is a case of its own and is not stopped. An answer of a partner bank, of the agency or of the e-signature service which comes after the withdrawal is taken and changes nothing (204; the partner callback does not answer 409 for it).
Why this default: 5.6 lists what ends in the case itself, and 12 says answers may come late.
Answer: open

## ASK-094 One endpoint for the case page and for the form of "Call customer"; German status text

Story: S22
Date: 2026-11-28
Default taken: the button "Customer withdraws" of "Call customer" and the action "Withdraw loan request" call the same operation `withdrawLoanRequest` and show the same reason form. The status `Withdrawn` reads `Zurückgezogen` in German. The form closes itself and says that the task is closed; the process closes the task.
Why this default: both say "withdraws the loan request as in 5.6" and the requirement gives the English status text only.
Answer: open

## ASK-095 Who may request an overdraft, and which accounts the form offers

Story: S23
Date: 2026-11-28
Default taken: only members of `ADVISORS` request an overdraft (403 for everybody else, also a team lead). The advisor of the case is the advisor of the customer in core banking, as for a loan request. The form offers the current accounts of the customer once the number is found, and chooses the account at once if there is only one. The module refuses an account which is not one of the customer's (400, field `currentAccount`, code `NOT_OF_THE_CUSTOMER`). The requested limit is refused outside 500 to 10,000 EUR (`OUT_OF_RANGE`) or not in steps of 100 EUR (`NOT_IN_STEPS`). To offer the accounts, the answer of `customerOf` carries the IBANs.
Why this default: requirement 8 names the group and the three rules of the fields and says nothing about the case of a wrong account or a team lead.
Answer: open

## ASK-096 The share comes from the decision table, the rounding and the 200 EUR from the module

Story: S23
Date: 2026-11-28
Default taken: the decision table `overdraft_limit.dmn` gives the share in percent (100, 50, 25, and 0 for every score it does not list, so also a missing score). The module rounds the share of the requested limit down to full 100 EUR and grants the limit only from 200 EUR on. A model task "Record granted limit" (the same pattern as "Record risk class") hands the share to the module; the gateway "Limit granted?" reads whether a limit is granted and takes the rejection as its default flow. A rejected request has no granted limit even if the table found a share.
Why this default: 8 says the table gives the share, rounded down to full 100 EUR, and that below 200 EUR the request is rejected; rounding in a FEEL expression would differ per engine.
Answer: open

## ASK-097 Letters, statuses and German texts of an overdraft request

Story: S23
Date: 2026-11-28
Default taken: `OVERDRAFT_CONFIRMED` (reference `<number>-OVERDRAFT_CONFIRMED`) carries `overdraftRequestNumber`, `currentAccount` and `grantedLimit`; `OVERDRAFT_REJECTED` carries `overdraftRequestNumber`; both go to the customer in the customer's language, once per request. Core banking is called with the request number as reference, so a task delivered twice sets the limit once. The statuses read `Credit check` / `Bonitätsprüfung`, `Limit set` / `Limit gesetzt`, `Rejected` / `Abgelehnt`; the end statuses are set by the two letter tasks. Case list columns: customer, requested limit, granted limit (once granted), status. Visible to `ADVISORS`, `TEAM_LEADS`, `RISK_TEAM` (section 3).
Why this default: 8 and 11.5 give the content of the letters and the columns only in outline and the German status texts not at all.
Answer: open

## ASK-098 The case page and process driver demo points of an overdraft request

Story: S23
Date: 2026-11-28
Default taken: the case page of an overdraft request is left to the story of the other case pages; this story brings title, columns and the header button with its form. The process driver has no demo point for an overdraft request: 13.4 lists none.
Why this default: the plan puts the pages in a later story, and 13.4 names only loan request points.
Answer: open

## ASK-099 The schedule of the monthly review is a property, read when the model is deployed

Story: S24
Date: 2026-11-28
Default taken: the timer start event "Review is due" reads its cron expression from the property `loan-maintenance.portfolio-review-cron` (default `0 0 6 1 * ?`, the first day of every month at 06:00) through the bean `portfolioReviewSchedule` (`${portfolioReviewSchedule.cron}`). The BPMS counts a cron in the time zone of the application, so the application runs in the time of Vienna; the module does not convert the cron. A changed property applies when a new version of the model is deployed, because an engine keeps the schedule of a model it already has. The Camunda 8 copy of the model has the cron as a literal (`0 0 6 1 * ?`) because that engine cannot read the property. Tests set the cron to every 30 seconds.
Why this default: 9.2 gives the time and the module configuration of this showcase wants durations and schedules configurable; a literal in the model alone could not be run in a test.
Answer: open

## ASK-100 Statuses, who requested and the start of a review

Story: S24
Date: 2026-11-28
Default taken: a review has the statuses `Running` (`Läuft`), `Finished` (`Abgeschlossen`) and `Nothing to review` (`Nichts zu prüfen`); the kind reads `Scheduled`/`Geplant` and `Requested`/`Angefordert`. "Select loans for review" sets `Nothing to review` and the end time when the selection is empty, because an end event cannot write. A scheduled review records the user `system` and has no reason; a requested one records the user the cockpit says is logged in (the body of the request carries only the reason). The loans of a review are rows of their own (loan account number, customer, last known score) which also hold the loan against other running reviews. A scheduled review does not take a loan which has no payout date and no review date (a missing value commits the bank to nothing). The 12 months and the 1 month of 9.3 are constants of the module, not properties. A number of a review is `PR-<year>-<6 digits>` with a counter per year; the case title is "Portfolio review PR-2026-000007, scheduled" and "Portfolioprüfung PR-2026-000007, geplant".
Why this default: 9.2 and 9.3 name the statuses and the rules but not who writes the status of an empty review, nor a loan without a date.
Answer: open

## ASK-101 The refusal of a second requested review, and what a review does until the credit checks exist

Story: S24
Date: 2026-11-28
Default taken: the module answers a second press while a requested review runs with 409 and the problem `review` / `STILL_RUNNING`; the dialog shows "A requested portfolio review is still running." (`Eine angeforderte Portfolioprüfung läuft noch.`) and stays open. A scheduled review running does not stop a requested one. The reason is trimmed, required, at most 200 characters (400, field `reason`, codes `MISSING` and `TOO_LONG`). Only `RISK_MANAGERS` start a review (403 for everybody else, a risk analyst too). Until the section "Review loan" exists, the path "yes" of "Any loans to review?" ends in a temporary end "Loans selected" and the review stays `Running`.
Why this default: 9.2 names the message but not the code of the answer nor the group check, and the plan builds the section in the next story.
Answer: open

## ASK-102 What the two modules say to each other about a credit check of a loan

Story: S25
Date: 2026-11-28
Default taken: `loan-maintenance` asks through `CreditChecks.request(CreditCheckAsked)` and `loan-approval` answers through `CreditCheckAnswers.finished(CreditCheckAnswer)`, both in `interaction-api`. The question carries who asks (`PORTFOLIO_REVIEW`), the review number, the loan account number and the customer number, as section 10 says; the answer carries the same and the score. `loan-approval` reads the rest of the customer (name, date of birth, address) from core banking, because section 10 names the customer number only. The credit check keeps the loan account in a new column `askingCaseItem` and hands it back to the review; asking again for the same review and loan asks nothing new. A review which does not wait any more (not `Running`) or a score which came before is ignored. The credit check of a review has no user: it records `system` as the user who caused it.
Why this default: 7 and 10 give the content of the messages in one line each, and one review asks once per loan, so the credit check needs a part of the case next to its number.
Answer: open

## ASK-103 How a run of "Review loan" knows that its loan is at risk

Story: S25
Date: 2026-11-28
Default taken: when the score arrives the module decides "Loan at risk?" (new score below 500, or 100 points or more below the last known score, see `LoanRiskRules`) and writes the loan account into the list `atRiskLoanAccountNumbers` of the review. The decision of a run asks whether its own loan is in that list, and "no" is the default flow. The list of the loans (`loanAccountNumbers`) and that list are declared aggregate values, and the section is declared `concurrent-branches-reviewed`: every run writes the row of its own loan, and the answers of the credit checks are taken one after the other with the review locked. The runs are correlated by the loan account number. The message may come before the run waits, so `message-time-to-live` is 10 minutes, as in loan-approval. The Camunda 8 copy is written, not run.
Why this default: a per-loan decision cannot be a boolean of the review, and a process variable per loan would break the rule that the aggregate carries what the process needs.
Answer: open

## ASK-104 The watch list, the decision and what the task shows

Story: S25
Date: 2026-11-28
Default taken: "Record review result" writes the review date (the day of the review in Vienna time), the new score and the watch list flag. A loan which was not at risk has no task and keeps its flag; a loan on the watch list which is no longer at risk stays on it until a risk analyst takes it off. `Put on watch list` for a loan which is on it changes nothing and is not counted as put on. `Take off watch list` is refused (400, field `decision`, code `NOT_ON_WATCH_LIST`) for a loan which is not on it, and the form offers it only then. The comment is trimmed, required for every decision except `No action`, at most 1,000 characters (`MISSING`, `TOO_LONG`). The title reads "Score of Jane Roe fell from 820 to 480" also when the new score is above the old one but below 500. The history of the form lists the earlier reviews which are done with the loan, oldest first, with the scores, the decision and who decided. The task is due 5 days after it opened (property `loan-maintenance.assess-loan-at-risk-within`), the cockpit notifies as each user set it, nobody is assigned, the candidate group is `RISK_TEAM`. Only `RISK_TEAM` opens, saves and completes (403 for everybody else, also a risk manager).
Why this default: 9.3 and 11.3 name the decision and the register fields but not these cases.
Answer: open

## ASK-105 The review report and the end of the review

Story: S25
Date: 2026-11-28
Default taken: "Send review report" sends `PORTFOLIO_REVIEW_REPORT` (reference `<review number>-PORTFOLIO_REVIEW_REPORT`, English) to the mailbox `RISK_MANAGERS` with `reviewNumber`, `reviewedLoans`, `loansAtRisk`, `putOnWatchList`, `takenOffWatchList` and `atRisk` (one entry per loan at risk: loan account, customer, old score, new score). `putOnWatchList` counts the loans which were not on the list before the review and are after it, `takenOffWatchList` the other way round. The same task sets the status `Finished` and the end time, because an end event cannot write; a task which is delivered twice sends one mail.
Why this default: 9.3 lists the counts but not the shape of the data, and the status of the end has to be written by a step.
Answer: open

## ASK-106 What the review still lacks

Story: S25
Date: 2026-11-28
Default taken: the case page of a portfolio review with its rows per loan, the case list columns of a review and the demo point "Loan at risk" of the process driver are left to the stories of the case pages and of the demo scenarios. The loan-maintenance tests run without loan-approval, so a stand-in for the credit check (`QuietCreditChecks`) takes the question and never answers there; the review which gets its scores is tested in loan-approval, which runs both modules. The browser test of the form starts a loan through its whole path (request, documents, rates, contract, payout) to get a loan into the register.
Why this default: the plan puts those pages and the demo points in later stories, and the register has no API of its own to fill.
Answer: open

## ASK-107 Who reads the process of a case, and what the module gives for it

Story: S26
Date: 2026-11-28
Default taken: the three reads `GET .../loan-requests/{number}/definitions`, `.../diagram` and `.../history` (the OpenAPI file of the GUI API, with the optional parameters `historyContext` and `processDefinitionId`) are open to everybody who sees a loan request in the cockpit (the same groups as the case page), unknown loan request 404, any other user 403. They only read what the BPMS knows, run without a transaction of their own and are the one place (`Workflow`) where the three calls of the BPMS are made. The history is passed on as the BPMS gives it (steps in execution order with start, end, canceled, error); the module decides nothing by it. The called process of a call activity (document check) is not drawn: the page asks for the case itself only.
Why this default: 11.5 says the page shows the process, but not who may see it, and the data of the case page are visible to the same people. The history of a remote BPMS lags, so nothing may depend on it.
Answer: open

## ASK-108 The end time and the final status of a case

Story: S26
Date: 2026-11-28
Default taken: the page shows the end time the cockpit reports for the case (`endedAt` of the case it was handed), and the status of the loan request, which it then labels "Final status". The module keeps no end time of its own. AC-39 is proven for a paid out and for a withdrawn loan request: the status in the case view, the end time in the cockpit and the end of the history in the BPMS.
Why this default: the cockpit already knows when the case ended (the end event reports it), and a second copy on the aggregate would be able to differ from it.
Answer: open

## ASK-109 What the open tasks part shows

Story: S26
Date: 2026-11-28
Default taken: the part asks the cockpit for the open user tasks of the case (`getUserTasks(true, true)`: only open ones, only those the user may see) and lists title, assignee, candidate groups and due date, with a button "Open" which lets the cockpit open the task. The list is read again whenever the cockpit hands the page the case again, and when an action of the page changed the case.
Why this default: 11.5 says "Open tasks of the case, from the cockpit"; the module has no list of its own and the permissions of a task are the cockpit's.
Answer: open

## ASK-110 What the details add

Story: S26
Date: 2026-11-28
Default taken: besides the data of the first page the details show, once they exist: interest rate and monthly instalment, signing date, end of the withdrawal period, loan account number and payout time; the risk assessment (who, recommendation, collateral, comment) and the approval (who, decision, reason) of the latest completed task of each; the answer of each partner bank (asked, offer with share, margin and validity, refusal with reason, no answer) with the chosen one marked. Everybody who reads the case sees all of it, collateral and comments included. Nothing is shown before it exists.
Why this default: 11.5 lists these details but no restriction by group.
Answer: open

## ASK-111 Where the parts sit on the page

Story: S26
Date: 2026-11-28
Default taken: the page has a new area `body` (open tasks, then the process) next to `information` (details) and `actions`; a cockpit without areas gets the area `all`, which holds details, open tasks, process and actions in this order. The area `actions` tells `body` as well as `information` when the case changed. The process is drawn with bpmn-js `NavigatedViewer` (pan and zoom), version 18.31.1 as in the blueprint, in a chunk of its own which the part loads with `import()` only when it draws, in the shadow root of the part, bpmn.io logo visible. Passed steps (with the end time) and the current step (no end time) are marked by CSS classes by element id; below the diagram the steps with a name are listed with start and end time, the running one says "running".
Why this default: the dev shell and the cockpit know `body`, `information` and `actions`; the diagram needs the wide area.
Answer: open

## ASK-112 What the case page still lacks

Story: S26
Date: 2026-11-28
Default taken: the part "Changes" (every change with who and when) is left to its own story. The case list columns of the loan request (customer, amount, status, advisor) exist since the first case pages; the columns of the other cases belong to the story of their pages.
Why this default: the plan puts them there.
Answer: open

## ASK-113 Where the history lives and what it audits

Story: S27
Date: 2026-11-28
Default taken: Hibernate Envers audits the aggregates of both modules (loan request, overdraft request, credit check, portfolio review, with the partner bank answers and the documents of a loan request). Not audited: the task rows (drafts and the data of a form), the counters, the rates and the rows of the loan register and of the reviewed loans. The one revision entity is in the new Maven module `audit`, which both workflow modules depend on.
Why this default: Envers allows one revision entity per persistence unit and the two modules share the unit, so it cannot sit in one of them; `interaction-api` is to hold nothing but the interface. The rows left out are not "a state of a case" a reader of the case asks for.
Answer: open

## ASK-114 Who is the person of a change

Story: S27
Date: 2026-11-28
Default taken: the person is the user the Business Cockpit says is logged in on a write request (POST, PUT, DELETE) to the API of a workflow module; the user is bound to the thread for that request and every change committed on it names the user. Every other change, made on a thread of the process engine, of a timer or of a callback of a surrounding system, is a change of "the system" (stored without a name, shown as "the system" / "das System"). A step which the engine runs in the same transaction as the user's action (no wait state between) is therefore the user's.
Why this default: the requirement names the person who caused an action and the system for what no person started; the engine decides in which transaction a step runs, and the module does not look into it.
Answer: open

## ASK-115 What a change shows

Story: S27
Date: 2026-11-28
Default taken: one entry per change which differs in a value of the case page (status, advisor, customer, phone, amount, term, purpose, promised date, documents with their checks, score, risk class, approval, partner bank answers, rate, instalment, signing, end of the withdrawal period, withdrawal, loan account, payout), with the old and the new value in English and German. Documents and partner answers are one value each (a list in one text). A change which differs in nothing of that (a task draft) is left out. The entries are the oldest first, the first one has no old values.
Why this default: 4 asks for "every state a case ever had, with who and when"; the page needs words, not rows of tables.
Answer: open

## ASK-116 Who reads the changes

Story: S27
Date: 2026-11-28
Default taken: the changes of a loan request are open to everybody who sees the loan request in the cockpit (same groups as the case page), unknown loan request 404, other users 403. The part sits in the areas `body` and `all`, below the process.
Why this default: the data of the page are visible to the same people; 11.5 puts "Changes" after "Process".
Answer: open

## ASK-117 What the history still lacks

Story: S27
Date: 2026-11-28
Default taken: the case pages of the overdraft request, credit check and portfolio review, which show the changes of their aggregates, belong to their story; the history of those aggregates is kept now and read by `ReviewChanges` (portfolio review) for its page. The history is cleaned up never (the tables only grow, H2 in memory).
Why this default: the plan puts the pages there; 4 does not name a retention time.
Answer: open

## ASK-118 Who may read the case page of an overdraft request and of a portfolio review

Story: S28
Date: 2026-11-28
Default taken: the page of an overdraft request is read by the groups who see overdraft requests in the cockpit (ADVISORS, TEAM_LEADS, RISK_TEAM), the page of a portfolio review by those who see reviews (RISK_MANAGERS, RISK_TEAM); every other user gets 403, an unknown number 404. Neither page has an action, so neither has a part for the area `actions`.
Why this default: 11.5 gives these pages no actions and no readers of their own; the page shows what the case list of the cockpit already lets the same people see.
Answer: open

## ASK-119 The link from a credit check to the asking case

Story: S28
Date: 2026-11-28
Default taken: the module API names the id the cockpit gave the asking case (`askingCaseWorkflowId`) only when the user is in a group which sees that kind of case (loan request, overdraft request, portfolio review) and the cockpit lists the case for the user. The page then shows the number as a link which asks the cockpit to open that case (`workflow.navigateToWorkflow`); without the id the page shows the number as text. So a risk manager sees a link to a portfolio review and no link to a loan request, and a risk analyst sees all three.
Why this default: 7 says "with a link to that case if the user may see it"; the module cannot know the id in the cockpit, so it asks the cockpit with the cookie of the user, and checks the groups itself, because the module must not trust the answer of a cockpit it cannot reach.
Answer: open

## ASK-120 The end of a case on the new pages

Story: S28
Date: 2026-11-28
Default taken: as on the page of a loan request, the end time is the one the cockpit reports for the case (`endedAt`), and the label of the status turns to "Final status" once it is there. The final statuses are `Limit set` or `Rejected` (overdraft request), `Finished` (credit check) and `Finished` or `Nothing to review` (portfolio review). A granted limit of a rejected request shows "none".
Why this default: AC-39 asks for end time and final status on every kind of case; the cockpit is the one place which knows when the process ended.
Answer: open

## ASK-121 The columns "asked for" and "loans at risk"

Story: S28
Default taken: the column "Asked for" of a credit check shows the number of the case which asked (as the module reported it before). The column "Loans at risk" of a portfolio review counts the loans whose new score made them loans at risk so far; the module reports the case again each time a loan becomes a loan at risk, so the number grows while the review runs. The columns of the loan request and of the overdraft request were there before.
Date: 2026-11-28
Why this default: 11.5 names the columns, not their values; the number of a case identifies it, the kind is on the credit check page.
Answer: open

## ASK-122 The language of mails to mailboxes and partner banks

Story: S29
Date: 2026-11-28
Default taken: letters to a customer use the preferred language of the customer (en or de); mails to an internal mailbox (RISK_TEAM, HEAD_OF_LENDING, RISK_MANAGERS) and to a partner bank are written in English, because neither has a language of its own in the data. The texts the service brings into the cockpit (titles, statuses, columns, forms, pages) are in both languages and the user picks.
Why this default: section 4 names task titles, case titles, forms, case pages, buttons and messages, not the mails to mailboxes; a mailbox is shared by people who may differ in language.
Answer: open

## ASK-123 Who counts as somebody who worked on a task

Story: S30
Date: 2026-11-28
Default taken: a user worked on a task when the user saved a draft of it or completed it. Opening the form to look does not count. Such a user stays admitted to the task in the cockpit (`admittedUsers`) and may read the form for good, also after leaving the group. The same holds for every task of both modules: Call customer, Check document, Check contract, Assess risk, Approve loan, Rate customer manually and Assess loan at risk.
Why this default: 11.2 says "somebody who opened a task to work on it", and the module can only tell work from a look by what the person did to the task; a draft or a completion is the proof of work, and a mere look would let everybody who browsed a task keep reading it.
Answer: open

## ASK-124 What a reader outside the group may do and see

Story: S30
Date: 2026-11-28
Default taken: a reader who worked on the task and is no member of the group any more gets the form with `readOnly: true`, every field filled and no working button. Save and Complete answer 403 to such a user. A member of the group who opens a task which is done gets the same read only form (before, the module answered an error). The reader sees what the task holds, case data and what was sent, but no other page of the case: the case page keeps its own groups.
Why this default: 11.2 says they "can no longer change it"; 11.3 says a form which a person may only read shows everything read only and no buttons. Opening the case page is a different right and stays with the groups of 11.5.
Answer: open

## ASK-125 What the search finds, and in which language

Story: S30
Date: 2026-11-28
Default taken: the text the search looks in holds, for a loan request, an overdraft request and every task of a loan request: customer name, customer number, the phone number as core banking has it, the digits of the phone number alone, and the case number. A credit check, its task, and the task "Assess loan at risk" hold name, customer number and case numbers (the loan account number for the loan task), never the phone number. A portfolio review holds no customer, so its text has none. The text is not per language, because numbers and names are the same in both. An overdraft request now keeps the phone number it read from core banking, which it did not keep before.
Why this default: 11.2 names the four search terms and says credit checks and portfolio reviews must not hold the phone number (section 4: personal data only where needed); the digits alone let a caller's number be found without the blanks and the plus.
Answer: open

## ASK-126 The driver plays the people of the process, where a simulated cockpit can log them in

Story: S31
Date: 2026-11-28
Default taken: the first step of a demo point (the advisor who requests the loan and calls) is done by the user whose cookie calls the driver, as ASK-014 said, or by `alice` if nobody sent a cookie. Every later step is done by the person of the process: `frank` (back office: documents, contract), `bob` (risk team: manual rating, risk assessment, assessment of a loan at risk), `dave` (an approver who did not assess), `grace` (risk manager: portfolio review, unless the caller sent a cookie). The driver logs them in at the simulated cockpit named by `process-driver.login-url`. Without that key (the real cockpit, profile `local`) it has nobody to log in and every step runs as the user of the dev shell, so a step which needs another group answers 403 and the driver says so.
Why this default: the module asks the cockpit who calls and the driver must not weaken that. A real cockpit login cannot be done by a program. The demo points of the requirement need five different people, so the dev shell with the simulated cockpit is the place where one click can reach them all.
Answer: open

## ASK-127 Which customer and which loan stand for each demo point

Story: S31
Date: 2026-11-28
Default taken: Call customer open, Documents being checked, Waiting for missing documents, Waiting for interest rates, Check contract open and Withdrawal period use Jane Roe (`C-100001`), 25,000.00 EUR over 60 months, three documents (a LOW loan). Manual rating open uses Paula Slow (`C-100005`, the agency never answers). Risk assessment open and Approval open use Mark Medium (`C-100007`, score 520), 20,000.00 EUR, which is HIGH. Waiting for partner banks uses Jane Roe with 150,000.00 EUR and four documents: it is MEDIUM and very large, bob assesses, dave approves, and the partner bank South answers only after a reminder. The documents are accepted by the back office at every point after "Documents being checked". "Waiting for missing documents" rejects the first document as expired. The advisor of the request is `alice` for all of them.
Why this default: 13.2 gives each test customer one behaviour, and 13.4 names where the case stands, not who the customer is. These pick the customer whose simulated behaviour leads there.
Answer: open

## ASK-128 "Manual rating open" names the credit check, "Loan at risk" names the review

Story: S31
Date: 2026-11-28
Default taken: the answer of the driver names the case where the task is. For "Manual rating open" that is the credit check (`CC-...`), because the task belongs to it and the credit check is a case of its own; the loan request is not named. The GUI API got `GET /loan-approval/api/loan-requests/{n}/credit-check` for this (members of the groups who see a loan request), which the case page may use for a link later. For "Loan at risk" the case is the portfolio review (`PR-...`) and the open task is the first open "Assess loan at risk" of that review.
Why this default: the dev shell page shows one case id and one task id, and a tester wants to open the page where the task is.
Answer: open

## ASK-129 Demo points which wait for time need the short durations of the demo

Story: S31
Date: 2026-11-28
Default taken: "Manual rating open" waits for the agency (2 days in the bank), and the demo point "Loan at risk" needs a loan which was paid out, so it waits for the withdrawal period (14 days) and the payout run (every working day at 16:00). With the durations of the bank the driver stops after `process-driver.timeout` (one minute) and says which task it missed. The tests of the modules set the durations in seconds (`agency-answer-within`, `withdrawal-period`, `payout-run-cron`), and so does a demo which starts the application with those keys. "Loan at risk" asks the driver of loan-approval over HTTP for a new loan in the state `LOAN_PAID_OUT` (a state of its own which only this demo point needs), and the key `process-driver.loan-approval-url` names it if it is not the same application.
Why this default: 13.1 says all durations are configurable so a demo can run them in seconds; the driver must not change a running application's configuration or the BPMS clock, only follow the real steps.
Answer: open

## ASK-130 The demo points after the rates publish for everybody who waits, and a running review blocks the next

Story: S31
Date: 2026-11-28
Default taken: "Check contract open" has treasury publish the rates through the test API of the simulator (`process-driver.simulator-url`; `application-local.yaml` names it), and every loan request which waits for the rates goes on, not only the new one. "Waiting for interest rates" does not publish, so it stays while nobody does. "Loan at risk" starts a requested review, which takes every loan of the register; while another requested review runs, the module answers 409 and the driver reports it, because a running review holds the loans.
Why this default: the publication is a call of treasury to the whole service; the driver has no way to publish for one case. The 409 is the rule of the review start and the driver does not bypass it.
Answer: open

## ASK-131 The Vue page of the process driver stays one page, and lists the states of the driver

Story: S31
Date: 2026-11-28
Default taken: the page "Process driver" of each dev shell already lists the states the driver reports, so the new demo points need no new form. The state names are the identifiers of the driver (`APPROVAL_OPEN`), not translated texts. The page got two more unit tests per module.
Why this default: the page is a tool of testers and developers, not a screen of the bank's users, so 11.2 does not ask for German names; a list from the driver cannot drift from it.
Answer: open

## ASK-132 The decision table test runs on Camunda 7 only

Story: S32
Date: 2026-11-28
Default taken: `RiskClassIT` (AC-16, every cell of the decision table at its edges) uses the Camunda 7 engine API to evaluate the table, so the profiles `operaton`, `cibseven` and `camunda8` leave it out of the test compile. The table is still run on those engines by every test which sends a loan request through the process.
Why this default: the test cannot compile against the packages of another engine, and a version for each engine would repeat 55 cases for no new rule. The acceptance criterion is proven on the engine the build runs on.
Answer: open

## ASK-133 CIB seven runs without its web applications

Story: S32
Date: 2026-11-28
Default taken: the profile `cibseven` of the application no longer has `cibseven-adapter-spring-boot-webapps`: with it the application does not start on Spring Boot 4.1 (`SevenWebclientContext` calls `PathMatchConfigurer.setUseSuffixPatternMatch`, which Spring Framework 7 removed). Cockpit, Tasklist and Admin of CIB seven are therefore not offered; Camunda 7 and Operaton keep theirs.
Why this default: a service that starts without a convenience beats one that does not start; the web applications were marked optional.
Answer: open

## ASK-134 The model asks the aggregate whether the risk is low, not for the risk class

Story: S32
Date: 2026-11-28
Default taken: the conditions of the gateway after "Determine risk class" read `${lowRisk}` and `${mediumOrHighRisk}` (two getters on the aggregate with `@SyncWithBPMS`) in the three engine copies of Camunda 7 type; before they read `${riskClass == "LOW"}`, which the start check of VanillaBP 2 reports as a fallback that will go. Camunda 8 keeps its FEEL condition on the result variable of the decision. The portfolio review keeps its two expressions into the application and says so with `accept-expressions-in-the-model: true`. `OverdraftTaskHandler` takes `sharePercent` as `Integer` and not `Number`, which the start check could not judge.
Why this default: the start has to be clean without a message that asks for an answer nobody gives, and the business content of the models does not change (names, order, decisions).
Answer: open

## ASK-135 One profile for the durations of a demo

Story: S32
Date: 2026-11-28
Default taken: `application-demo.yaml` in the application, switched on with `--spring.profiles.include=demo`, sets the durations of 13.1 to seconds (withdrawal period 10 s, payout run every 10 s, agency 10 s, reminder 10 s, partner deadline 25 s, offer 2 minutes, missing documents 2 minutes, scheduled review every 10 minutes). The due dates of tasks keep the day as their unit.
Why this default: 13.1 asks that a demo can run the durations in seconds and the README says where; one file is that place. The values are the ones the tests use, a little longer where a person has to click.
Answer: open

## ASK-136 What counts as a test which names an acceptance criterion

Story: S32
Date: 2026-11-28
Default taken: `plan/checks/ac-coverage.sh` accepts the id `AC-nn` in a `@DisplayName`, a `@ParameterizedTest(name = ...)`, or the title of an `it`, `test` or `describe` of a TypeScript test, in a test source of any module. A comment or an assertion message does not count. `plan/AC-MAP.md` is its output.
Why this default: the requirement asks for a test whose name carries the id; a mention in a comment proves nothing.
Answer: open
