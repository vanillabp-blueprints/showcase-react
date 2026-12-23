# Questions

## ASK-001 Which flow of each decision is the default?

Story: S01c and later
Date: 2026-11-23
Default taken: the flow which spends no money and commits to nothing: "Risk class?" default reject path is `reject`; "Approved?" default `no`; "Offer found?" default `no`; "Very large loan?" default `no`; "Loan at risk?" default `no` (no task); "All documents accepted?" default `no`; "Limit granted?" default `no`.
Why this default: nothing is paid out or committed unless a condition says yes.
Answer: The requirement now says (section 4, "Decisions"): every decision in the models has exactly one outcome for every case, and where a value is missing, the path that spends no money and commits to nothing applies. The default taken matches it.

## ASK-002 Which Maven group id and base package?

Story: S01
Date: 2026-11-23
Default taken: group `com.example.bank`, packages `com.example.bank.loanapproval` and `com.example.bank.loanmaintenance`, version 0.1.0-SNAPSHOT.
Why this default: the package gives no other hint.
Answer: Accepted.

## ASK-003 Which keys of the cockpit users: requirement groups ADVISORS etc. versus Keycloak groups?

Story: S01
Date: 2026-11-23
Default taken: add groups `ADVISORS, TEAM_LEADS, BACK_OFFICE, RISK_TEAM, APPROVERS, RISK_MANAGERS` and the test users of requirement section 3 to `business-cockpit-backend/keycloak/realm.json`; the old users clerk/olaf stay.
Why this default: section 3 names them and the PROMPT allows more users and groups there.
Answer: Accepted.

## ASK-004 Database?

Story: S01
Date: 2026-11-23
Default taken: H2 file/memory with JPA for development and tests, Camunda 7 embedded engine on the same DB, no Flyway/Liquibase (persistence-flyway/liquibase left out).
Why this default: runs on a developer machine without extras; schema migration is not required.
Answer: Replaced by ASK-011.

## ASK-005 Frontends the blueprints only have for React

Story: S01
Date: 2026-11-23
Default taken: case page, header button and columns are written in Vue with the module kit, following the Vue user-task blueprint and the cockpit docs.
Why this default: the cockpit UI framework is Vue, no Vue blueprint exists for these parts.
Answer: Accepted for this build. The skills will get a Vue variant of these parts.

## ASK-006 Vuetify in the parts of the modules

Story: S01
Date: 2026-11-23
Default taken: the parts of both modules are Vue 3.5.46 components with the CSS custom properties of the cockpit's theme (`--bc-*`) and a few plain styles. They do not use Vuetify 4.3.4.
Why this default: the parts live in a shadow DOM, where the styles of Vuetify do not reach without a build of its own, and the Vue user task blueprint uses no component library either. The look follows the theme tokens.
Answer: Accepted. The theme tokens keep the parts in line with the cockpit when its theme changes.

## ASK-007 Who keeps the users and groups for the modules

Story: S01
Date: 2026-11-23
Default taken: the token of the cockpit's login carries the user id only, so the application brings a `UserDirectoryService` which reads the users and their groups from `bank.users` in `application.yaml` (the nine test users of the requirement, the same ids and groups as `business-cockpit-backend/keycloak/realm.json`). The module tests use the same list in `test-support`.
Why this default: the cockpit's Keycloak directory is part of the cockpit library, which a workflow module does not pull in. A deployment replaces the class by one which asks its directory.
Answer: Accepted for this build. The Business Cockpit will offer workflow modules a way to read users and their groups, so a module needs no list of its own.

## ASK-008 Areas of the forms and of the case page

Story: S01
Date: 2026-11-23
Default taken: a form and the case page bring the web component of the area `all` only. The cockpit draws it when a part names no area it knows.
Why this default: one component keeps the data and the button together, and the checklist of the cockpit allows it. The areas `body`, `information` and `actions` can be added per form later without a change of the API.
Answer: Accepted.

## ASK-009 Which groups see the module `loan-approval`

Story: S01
Date: 2026-11-23
Default taken: the module registers the group `ADVISORS` (and `loan-maintenance` the group `RISK_MANAGERS`), because both buttons of the modules known so far belong to these groups. Members of other groups still get their tasks and cases listed, which the reports decide; they just do not load the module for its header. The data entry of the header checks the group once more.
Why this default: a user who may see no part of the module must not even load a file of it. If a later part of the module is needed by another group outside the lists, the groups of the module grow with it.
Answer: The default was wrong: a user with a task of the module must load the module. The module lists every group of the new table in section 3; the header buttons keep their own check (feature role).

## ASK-010 Where the clients and the login of the tests live

Story: S01
Date: 2026-11-23
Default taken: a module `test-support` at the root holds the extension which suppresses output, the wait for the simulator, `GeneratedClients` (turns a generated interface into a client at one address, for one logged-in user) and `CockpitLogin` (signs the cookie of a test user). The generated Java sources of every API go to the folder `target` of the root, not into the module.
Why this default: `plan/checks/structure.sh` fails on the text `RestClient` and on `@GetExchange` in the folders of the modules, and both are in every generated client and in every factory which turns one into a client. The check looks for hand written REST clients, so the one factory sits in `test-support` where it is meant to be, and the generated sources stay out of the module folders.
Answer: Accepted for this build. The structure check of the skill will tell generated clients apart from hand-written ones, so generated sources can stay in their module.

## ASK-011 Database of the application

Story: S01
Date: 2026-11-23
Default taken: the application uses an H2 file `./data/loan-service` (and `ddl-auto: update`), the tests use H2 in memory. This changes ASK-004 for the running application.
Why this default: the Business Cockpit keeps its cases, and a service which counts again from 1 after each restart hands out the number LR-2026-000001 twice.
Answer: Accepted.

## ASK-012 The second workflow module before its story

Story: S01
Date: 2026-11-23
Default taken: `loan-maintenance` has a stand-in process `portfolio_review` (start event "Portfolio review requested", temporary end), an aggregate with the number only, an empty task handler, its module details (group `RISK_MANAGERS`) and a manifest without entries. The model has no timer and no message start event yet.
Why this default: VanillaBP wires a workflow module only when it has a workflow service, and the module has to register at the cockpit at once. The real elements come with the stories of the portfolio review.
Answer: Accepted.

## ASK-013 Keycloak realm

Story: S01
Date: 2026-11-23
Default taken: the groups and the nine test users of requirement section 3 were in `business-cockpit-backend/keycloak/realm.json` and in the running Keycloak already when the story started (the backend repository already had them). Nothing was changed there. The password of each user is its user name.
Why this default: nothing to decide.
Answer: Accepted.

## ASK-014 Where the risk class is kept

Story: S01c
Date: 2026-11-23
Default taken: the decision table "Determine risk class" (`determine_risk_class.dmn`, evaluated by the engine at the business rule task) hands its result to the gateway "Risk class?" as the engine's own result `riskClass`. The loan request does not keep the risk class yet, and its case page shows the score only. The first task behind the gateway which needs the class (the stories of "Assess risk" and of the rejection) records it from the decision's result, as the blueprint `bpmn-business-rule-task` does.
Why this default: the model of the business has no task between the decision and the gateway, and the blueprint's recording task would be an element the business never drew. The result of a decision table is an output of the engine, not business state the model carries around.
Answer: Replaced by ASK-017.

## ASK-015 Interim end for risk classes other than LOW

Story: S01c
Date: 2026-11-23
Default taken: the gateway "Risk class?" has the flow `low` (condition on the risk class) and its default flow `reject` (as ASK-001 says), which ends at a stand-in wait "Temporary wait, not low" (a message catch event nothing sends, so such a case stays open and is visibly not on the way of a LOW loan). The flow "medium or high" is not in the model copy yet. So until "Assess risk" and "Send rejection letter" are built, a MEDIUM, HIGH or REJECT loan waits there.
Why this default: the stories of those paths bring their elements; the default flow spends no money and commits to nothing.
Answer: Accepted.

## ASK-016 How the agency's callback finds the service, and who may call it

Story: S01c
Date: 2026-11-23
Default taken: the module offers the callback of `credit-agency.yaml` as `POST /loan-approval/callbacks/credit-agency` (an API file of its own, `credit-agency-callback.yaml`, because the generator writes no code for a callback), without the login of the cockpit, because the agency is no user of the cockpit. The address the agency gets in every request is `loan-approval.credit-agency-callback-url` (`${SERVICE_URL}/loan-approval/callbacks/credit-agency` in the profile `real`). No API key protects it, the contract of the agency names none for the callback.
Why this default: the contract says so. A deployment may put the path behind a gateway which checks the agency.
Answer: Accepted.

## ASK-017 How the risk class gets onto the loan request

Story: S01d
Date: 2026-11-23
Default taken: the model copy has a technical step "Record risk class" between "Determine risk class" and the gateway "Risk class?". An input mapping hands the result of the decision table (`${riskClass}`) to the step, `@TaskParam("riskClass")` reads it, and the loan request keeps it in its own attribute `riskClass` (not shared with the BPMS). The gateway still reads the result of the engine. This replaces ASK-014, which waited for the first task behind the gateway.
Why this default: the columns of the lists, the case page, the forms, the pricing and the later stories need the class on the loan request, and the engine's result is gone from the aggregate's view. The blueprint `bpmn-business-rule-task` records the result in a task too. The step is not in the model of the business, so its documentation says it is technical.
Answer: Accepted.

## ASK-018 Who may publish the interest rates, and how treasury shows it

Story: S01d
Date: 2026-11-23
Default taken: the endpoint of treasury is `POST /loan-approval/treasury/interest-rates/publications` of the module, outside of `/loan-approval/api`. The contract asks for an OAuth2 token with the scope `rates.publish`. The module checks a bearer token against the key `loan-approval.treasury-token` (`treasury-demo-token` in `loan-approval.yaml`, `${TREASURY_TOKEN}` in the profile `real`) and answers 401 as a problem detail without it. A deployment which has an authorization server replaces the filter by a resource server which checks the scope.
Why this default: the contract names the scope, but this project has no authorization server, and a static token is what the simulated treasury can show.
Answer: Accepted.

## ASK-019 Where the status "Waiting for interest rates" is set

Story: S01d
Date: 2026-11-23
Default taken: "Record risk class" sets the status `Waiting for interest rates` when the class is LOW. A catch event cannot call code, and the model has no step between the gateway and the wait. The stories of the other paths (the risk assessment, the partner banks) bring steps of their own in front of the wait, and then the status moves to the step which is last before it.
Why this default: the only way a LOW loan goes on today is to the wait for the rates, so the status is true from the moment the class is known.
Answer: Accepted.

## ASK-020 What the service does with "Contract declined" before its story

Story: S01d
Date: 2026-11-23
Default taken: the callback of the e-signature service takes a DECLINED event and answers 204, writes it to the log and changes nothing: the model has no "Contract declined" step yet. The callback is the same endpoint for both events.
Why this default: the story of the declined contract and of the expired offer brings the event based gateway; until then the case waits for the signature as before.
Answer: Accepted.

## ASK-021 The case list of the cockpit gets the current status

Story: S01d
Date: 2026-11-23
Default taken: the loan request tells the cockpit about its changed details (`aggregateChanged(loanRequest)`) when the status or the risk class changes: at the credit check, after the call, when the class is recorded, when the offer is priced, when the contract is sent and when "Check contract" opens. Until now the case list showed the status of the day of the request.
Why this default: the columns of the case list (status) and the risk class would be stale otherwise.
Answer: Accepted.

## ASK-022 When is the advisor of a case no longer changeable

Story: S03
Date: 2026-11-23
Default taken: the advisor can be changed while the case is open, that is until it ended. If "Call customer" is open, it moves to the new advisor; if it is done, only the advisor of the case changes. A case which ended refuses the change with a reason (409, `CASE_ENDED`) and the page loads it again.
Why this default: the table of 11.5 says the action is for an "open" case and moves the call "if Call customer is open".
Answer: Accepted.

## ASK-023 Where "Very large loan?" sits in "Assess risk"

Story: S07b
Date: 2026-11-23
Default taken: the section starts with the gateway "Very large loan?" and the escalation throw "Very large loan", and only then comes the task "Assess risk". In the file of the business the gateway and the throw come after the task. The names, the decision (`yes` at 100,000.00 EUR or more, default `no`), the escalation, the non-interrupting boundary event and "Inform head of lending" are as in the file.
Why this default: acceptance criterion AC-21 and step 5.2 say the head of lending gets the mail while "Assess risk" is still open and "the risk assessment goes on at the same time". With the gateway behind the task, the mail would only be sent after the analyst finished, when there is nothing left to go on at the same time.
Answer: The requirement now says (5.2), and the model now shows: the section "Assess risk" starts with "Very large loan?" and the escalation "Very large loan", and then the task "Assess risk" opens, so the head of lending gets the mail while the risk is being assessed. The default taken matches it. The business model joins the two paths of the decision with a gateway in front of the task.

## ASK-024 Where the very large loan decision reads its amount

Story: S07b
Date: 2026-11-23
Default taken: the loan request keeps a flag `veryLargeLoan`, written when the loan is requested from `loan-approval.very-large-loan-from-amount` (100,000.00), and the gateway reads the flag. The mail names the loan request number, customer, amount and risk class.
Why this default: a case keeps the rules it started with (section 4), and the threshold is configurable.
Answer: Accepted.

## ASK-025 What the case shows between the approval and the partner banks

Story: S08
Date: 2026-11-23
Default taken: after the approval the path joins the gateway "Partner share needed?" (yes from 100,000.00 EUR, kept on the loan request from the day of the request, default `no`). A loan which needs a partner share waits at the stand-in "Temporary wait, partner banks" (a message nothing sends) with the new status `Waiting for partner banks` (requirement 5.7). A smaller loan goes on to "Interest rates published" and shows `Waiting for interest rates`. The path "low" of "Risk class?" now goes through the same join gateway as in the file of the business. The status `Waiting for approval` is set while "Approve loan" is open.
Why this default: the story of the partner banks comes later, the status names of 5.7 exist for both waits, and the loan must not show `Waiting for approval` after it was approved.
Answer: Accepted.

## ASK-026 How four eyes is told to the cockpit and enforced

Story: S08
Date: 2026-11-23
Default taken: the task "Approve loan" reports `excludedCandidateUsers` with the risk analyst of the loan (once there is one) and the requester, so the cockpit does not offer the task to them. The form of such a user is read only, tells `fourEyesBlocked`, and completing or saving a draft is refused with 403 by the application service, which gets the user from the security context of the GUI API (the module has no client imports, see `structure.sh`). A read only form does not note the user as an editor of the task, so the cockpit admits nobody who was blocked.
Why this default: section 11.4 says the cockpit does not offer the task, the form is read only if they open it anyway, and completing is refused. The blocked person may still read the form because a member of APPROVERS may read every form of this task.
Answer: Accepted.

## ASK-027 Approval reason of an approve and the case page

Story: S08
Date: 2026-11-23
Default taken: an approval may carry a reason (11.3 only requires it for a rejection and limits it to 1,000 characters). The case page shows the decision, who decided and the reason once the task is done, never a draft. `NOT_APPROVED` is the reason of the rejection letter when an approver rejected, `CREDIT_SCORE_TOO_LOW` stays the one for the low score; both flow into the same step "Send rejection letter" and the loan request knows which one applies.
Why this default: nothing in the requirement forbids a reason for an approval, and the case page needs the result of the task as it does for "Assess risk".
Answer: The requirement now says (11.3, "Approve loan"): the reason is optional for Approve and required for Reject. The default taken matches it.

## ASK-028 How a simulated partner bank knows customer C-100008

Story: S09
Date: 2026-11-23
Default taken: the simulated partner banks all refuse a request whose credit score is 790. That is the score the simulated credit agency gives customer C-100008 (Nora Nopartner), and no other test customer has it. A partner bank gets no customer number in the contract (`partner-bank.yaml`), because personal data goes only to the systems which need it for their job, so the score is the only data of the request which names her.
Why this default: 13.3 says every partner bank refuses for C-100008, 13.1 says a simulated system picks its behaviour from the data it gets, and the contract may not carry the customer number.
Answer: The requirement now says (13.3): every partner bank refuses a request with the score 790, which is the score of C-100008, because a partner bank gets no customer number. The default taken matches it.

## ASK-029 Where the rules of the partner banks of a loan are kept, and how the timers read them

Story: S09
Date: 2026-11-23
Default taken: when a loan which needs a partner share is requested, the loan request keeps the ids of the partner banks which are active that day (`partnerBankIds`, the collection of "Get partner offer"), the time to the reminder, the time to the missing answer and the minimum validity of an offer. The timers "2 days" and "3 days" read the durations as ISO 8601 text (`partnerReminderAfter`, `partnerAnswerDeadline`). The answer of each partner bank is a row of its own (`PartnerBankAnswer`), written by the instance of that partner bank only; the loan request gets the chosen partner bank at "Choose best offer", after the join. The three partner banks have one client each (`partner-bank-north|south|east.client.base-url`), because every partner bank offers the same API at its own address.
Why this default: section 4 says a case keeps the rules it started with (as ASK-024), and the instances run at the same time, so none of them may write the loan request (persistence-parallel-branches).
Answer: Accepted.

## ASK-030 The wait for the partner answer is told which instance it is

Story: S09
Date: 2026-11-23
Default taken: all instances of "Wait for partner answer" wait for the same message, so the receive task keeps its partner bank id in the local variable `loan_approval-Partner answered` (an input mapping of the model), which VanillaBP compares with the correlation id of the message. The model copy has this mapping, the business model does not.
Why this default: the engine needs it to tell the instances apart; the content of the business model is unchanged.
Answer: Accepted.

## ASK-031 Interim end of "Offer found?" no, until its story

Story: S09
Date: 2026-11-23
Default taken: the flow `no` of "Offer found?" (the default flow, ASK-001) ends at the stand-in wait "Temporary wait, no partner offer" (a message nothing sends), until the story of the rejection replaces it by "Send rejection letter" and "Loan rejected". "Partner share needed?" `no` and "Offer found?" `yes` join at the gateway of the business model before "Interest rates published".
Why this default: as ASK-015 and ASK-025.
Answer: Accepted.

## ASK-032 How long the offer is valid, and where the timer reads it

Story: S10b
Date: 2026-11-24
Default taken: `loan-approval.offer-valid-for` (P14D) is both the expiry of the envelope at the e-signature service and the time of the timer "14 days". The moment is written to the loan request when the contract is sent (`offerExpiresAt`), and the timer reads it as `${offerExpiry}`, as the other timers do. The tests use PT20S.
Why this default: a case keeps the rules of the day it started (section 4), and one value for the envelope and the timer cannot drift apart.
Answer: Accepted.

## ASK-033 What the withdrawal writes when, and what it leaves running

Story: S11
Date: 2026-11-24
Default taken: the call which asks for the withdrawal checks the rules (open, not paid out, not withdrawn, reason required, at most 1,000 characters), writes who, reason and moment to the loan request and sends the message "Withdrawal requested". "Record withdrawal" then sets the status Withdrawn and voids an envelope which is still open, "Confirm withdrawal" sends the letters. Because who and why are written at the call, a second call is refused at once, also before the process reached its end. The credit check of the loan request is a case of its own and keeps running; its late score is ignored by the withdrawn loan request, as are late answers of partner banks and of the signer.
Why this default: section 5.6 names the reason as required and the second call must change nothing; a credit check is a case with its own number (section 7).
Answer: Accepted.

## ASK-034 Which test loans reach the contract without a risk assessment

Story: S10
Date: 2026-11-24
Default taken: the tests of the customer who declines (C-100003, score 700) and of the one who never answers (C-100004, score 650) use a loan of 8,000.00 EUR, which is LOW risk. With the default 25,000.00 EUR their loans are MEDIUM and wait for a risk assessment and an approval first.
Why this default: AC-32 and AC-33 name the customer only, and the short way keeps the tests about the contract.
Answer: The requirement now says (AC-32 and AC-33): both criteria use a loan of 8,000.00 EUR. The default taken matches it.


## ASK-035 A technical step records the limit the decision table found, and what "granted limit" means

Story: S12
Date: 2026-11-24
Default taken: the model copy of `overdraft_request` has a technical step "Record granted limit" between "Determine overdraft limit" and the gateway "Limit granted?", as ASK-017 does for the risk class: an input mapping hands `${grantedLimit}` (the result of the decision table) to the step, `@TaskParam` reads it, and the overdraft request keeps it as the determined limit. The gateway still reads the result of the engine (`${grantedLimit >= 200}`, flow `no` is the default, ASK-001). The granted limit of the case page and of the case list is only filled once core banking set the limit ("Set limit in core banking"); a rejected overdraft request shows none, although the table found 100 EUR for it.
Why this default: the case page, the columns and the call to core banking need the value on the aggregate; a limit which was refused was never granted, so the page does not say it was.
Answer: The requirement now says (section 8): a rejected overdraft request has no granted limit. The default taken matches it. The technical step is accepted.

## ASK-036 How the granted limit is written in the confirmation letter, and the German word of the case title

Story: S12
Date: 2026-11-24
Default taken: the letter `OVERDRAFT_CONFIRMED` carries the granted limit as text with two decimals (`grantedLimit` = `700.00`), next to the overdraft request number and the IBAN, because the correspondence contract fixes no field for it and the other letters carry text only; the language of the letter is the preferred language of the customer (de or en). The case title is "Überziehungsrahmen OD-2026-000042, ..." in German as section 11.2 says, the credit check says "Überziehungsantrag" for the asking case (the wording of its page text), in French both say "Demande de découvert".
Why this default: nothing in the requirement fixes the data of the letter; the wording follows the requirement where it names one.
Answer: The requirement now says (section 8 and 11.2): the letter OVERDRAFT_CONFIRMED names the overdraft request number, the current account and the granted limit, and the overdraft case is "Überziehungsrahmen" in every German text. The letter matches it (the IBAN is the current account). The credit check does not: where it names the asking case in German, it must say "Überziehungsrahmen" too, not "Überziehungsantrag".

## ASK-037 The limits of the overdraft form are configuration, and what the form refuses

Story: S12
Date: 2026-11-24
Default taken: `loan-approval.minimum-overdraft-limit` (500), `maximum-overdraft-limit` (10000) and `overdraft-limit-step` (100) are properties like the limits of a loan. The module refuses with a problem for each field (customer number invalid or unknown, no current account, an account which is none of the customer's, a limit out of range, a limit which is no multiple of the step, which includes cents) and creates no case. The decision table rounds down to full 100 EUR by itself, also for a requested limit which is no multiple of 100.
Why this default: section 4 says a case keeps the rules of its day; the limit of 200 EUR for the gateway is part of the model as in the business file.
Answer: Accepted.

## ASK-038 The schedule of the review is a bean the timer asks, and the engine reads a cron in its own time zone

Story: S13
Date: 2026-11-24
Default taken: the timer start event "Review is due" has `${portfolioReviewSchedule.cycle()}` as its cycle. The bean `ReviewSchedule` returns `loan-maintenance.review-schedule`, which is `0 0 6 1 * ?` (the first day of every month at 06:00) by default and `R/PT4S` in the tests. The engine reads the expression once, when the model is deployed, so a changed schedule needs a restart. A cron expression runs in the time zone of the JVM of the service, not in `loan-maintenance.zone`; a deployment which does not run in Vienna time sets the JVM zone (`-Duser.timezone=Europe/Vienna`).
Why this default: section 4 says all times are Vienna time and section 13.1 says every duration is configurable; Camunda 7 has no zone for the cron of a timer start event, and a start event has no aggregate to read the schedule from.
Answer: Replaced by ASK-049.

## ASK-039 A scheduled review has the system as its initiator, and a requested review records its risk manager

Story: S13
Date: 2026-11-24
Default taken: the cockpit asks every report for the person who caused it. A requested review answers `requestedBy` (the user who pressed the button), a scheduled one answers the constant `Initiator.SYSTEM`, because no user caused it. Two presses of "Start portfolio review" at the same time meet at the locked counter of the numbers `PR-yyyy-nnnnnn`: the second one is refused with 409, the first one starts the review.
Why this default: section 4 ("who did it") names the start of a review as an action which records who did it; nobody does it at 06:00 on the first of a month.
Answer: The requirement now says (section 4, "Who did it"): a scheduled portfolio review and every step it causes are done by "the system". The default taken matches it.

## ASK-040 The process driver of the portfolio review does not fill the register

Story: S13
Date: 2026-11-24
Default taken: the driver of `loan-maintenance` starts a requested review as a risk manager and waits for the state `LOANS_SELECTED` or `NOTHING_TO_REVIEW`. It does not put loans into the register: the register is filled only by the message "Loan paid out" of `loan-approval`, and the driver knows the module through the API of its user interface and no other. A demo of a review brings loans to "Loan paid out" with the driver of `loan-approval` first. A state which needs a loan says so when the register is empty. The tests of the module seed the register through its repository.
Why this default: the driver never jumps into the engine or the data of a module (working in stories), and an endpoint which writes into the register would be a way around the message the two modules agreed on.
Resolved in S15 by ASK-051: the demo scenario "Loan at risk" registers a loan through the message "Loan paid out".
Answer: Replaced by ASK-051.

## ASK-041 The mails of the portfolio review use the shared port of the correspondence service

Story: S13b
Date: 2026-11-24
Default taken: `loan-maintenance` sends `PORTFOLIO_REVIEW_REPORT` through the port `Letters` of `external-systems/letters/port`, the one `loan-approval` uses, and not through a port of its own. The workflow module depends on `letters-port` only, never on an adapter or a client; the application brings the adapter once for both modules. The mail goes to the mailbox `RISK_MANAGERS` with the numbers of the review as data (reviewed, at risk, put on the watch list, taken off, the loans at risk with old and new score), the reference is `<review number>-PORTFOLIO_REVIEW_REPORT-1`, so a repeated step sends nothing twice.
Why this default: the port is no part of one module, it is the way to the one correspondence service of the bank; a second port with the same interface would only copy it. The ports-only rule holds either way.
Answer: Accepted.

## ASK-042 A portfolio review is told apart from loans for the simulated agency by the callback address

Story: S13b
Date: 2026-11-24
Default taken: section 13.2 says the simulated agency gives Jane Roe (`C-100001`) the score 480 when a portfolio review asks and 820 otherwise, but the contract of the agency (`credit-agency.yaml`) has no field for who asks. The credit check of `loan-approval` writes the kind of case which asked into the callback address it gives the agency, `.../callbacks/credit-agency?askedBy=PORTFOLIO_REVIEW`. A real agency calls the address as given and reads nothing of it; the simulated one reads the query. The credit check itself did not change for the new asker: it knew `Asker.PORTFOLIO_REVIEW` already, and it knows nothing of the module `loan-maintenance` (`ModulesKnowNothingOfEachOtherTest`).
Why this default: the contract of the agency stays as the business gave it, and the simulator needs no knowledge of the bank's modules beyond the kind of case.
Answer: The requirement now says (7 and 13.2): the request to the agency names the purpose of the inquiry (the new field `purpose` in `credit-agency.yaml`), and the simulated agency picks the score of a portfolio review from the purpose PORTFOLIO_MONITORING. The default taken does not match: the request sends the purpose, and the callback address no longer carries who asked.

## ASK-043 The gateway "Loan at risk?" asks a bean, the answer of a credit check is matched by its number

Story: S13b
Date: 2026-11-24
Default taken: the loans of a review run at the same time, so no value of the portfolio review belongs to one loan. The condition of "Loan at risk?" is `${loanAtRisk.of(portfolioReviewNumber, loanAccountNumber)}`: the bean reads the row of the loan, in which the rule was applied when the score arrived (`AtRiskRule`: below 500, or 100 points or more below the last known score; both limits are configuration). A loan without an answer is not at risk (default flow `no`, ASK-001). The request for the credit check carries who asked, the number of the review, the customer and the user (`CreditCheckRequest` has no loan account number and the credit check must not change); the answer is matched to the loan by the number of the credit check, which names exactly one loan. The message "Credit check finished" is correlated by the number of the loan account, which the section hands to the catch event as an input parameter.
Why this default: a technical step "Record ..." would write the review, which parallel sections never do; the shared interface has fields for the case and the customer, and a credit check number is unique.
Answer: Accepted.

## ASK-044 What a loan at risk shows in the list of cases, and who is the initiator of its credit check

Story: S13b
Date: 2026-11-24
Default taken: the column "loans at risk" of the list of cases counts the rows of the review whose rule said yes, read when the cockpit is told that the case changed (after every score, every decision and every result), and not a value written into the review. A scheduled review has nobody who asked, so its credit checks get the constant `Initiator.SYSTEM` as the user whose action caused them. "Take off watch list" is offered and accepted only while the loan is on the watch list in the register right now, not only when the review took it.
Why this default: parallel sections write rows of their own and never the review (ASK-043); section 4 wants every action to record who did it, and nobody does it at 06:00.
Answer: The requirement now says (section 4, "Who did it"): a scheduled portfolio review and every step it causes are done by "the system". The default taken matches it.

## ASK-045 The history of changes is Hibernate Envers on the loan request, and the person is bound by the request

Story: S14
Date: 2026-11-24
Default taken: `LoanRequest` and `LoanDocument` are `@Audited`, the user tasks (`tasks`) are not: they are bookkeeping of the forms. The revision entity `LoanRequestRevision` keeps the number, the moment and the user. The user is the one who calls the API of the parts below `/loan-approval/api`: an interceptor binds the authenticated name to the thread for the length of the request, so the change which the request makes names the person, whatever the action (request, task, not reached, advisor, withdrawal, documents). Everything else, the callbacks of the agency, the e-signature service and the partner banks, treasury, the timers and the engine's own threads, names the constant `Initiator.SYSTEM` (`system`), which is also what the cockpit shows as initiator. The part "Changes" lists a change when one of 27 properties differs from the state before (a person knows them: status, advisor, amount, documents, score, risk, approval, payout and so on). A change of bookkeeping only (version, tasks, who acted last) is left out. The changes of the documents are looked up as well, because a document is a row of its own and the row of the loan request may stay as it is.
Why this default: section 4 wants every state with who and when; comparing the shown values gives one entry per real change and needs no flags per property. Binding the user around the request is the only place where a person is known, the services below it stay free of it.
Answer: Accepted.

## ASK-046 The part "Process" draws the model itself, and only for a loan request

Story: S14
Date: 2026-11-24
Default taken: `GET /api/loan-requests/{number}/process/diagram` serves the BPMN XML the BPMS holds for the case (the model it started on), `.../process/history` the steps with start and end time and the elements where the case stands (open steps, none for an ended case). The page draws the XML as SVG from its own `BPMNDI` part (events, gateways, tasks, arrows), coloured green for passed and orange for the current step, and lists the steps which have a name in the model. It uses no library such as bpmn-js, because the packages of the cockpit's registry bring none and the page needs nothing else. The called model "Check documents" is shown as one step, a drill-down into it (the `historyContext` of the blueprint) is not built. The parts "Process" and "Changes" exist for the loan request only; the page of the overdraft request, of the credit check and of the portfolio review show end time and final status but no tabs (the requirement lists the two parts for the loan request page only).
Why this default: 11.5 puts "Process" and "Changes" on the loan request page. A drill-down into the document check would need a second diagram per call activity.
Answer: The default for the diagram was wrong. A BPMN diagram is drawn with bpmn-js (https://bpmn.io/toolkit/bpmn-js/), in the browser and in a build, even when the npm registry of the cockpit does not carry it. The page loads it only where it shows the diagram. The rest (the parts "Process" and "Changes" on the loan request page only, no drill-down) is accepted.

## ASK-047 Search by phone number finds loan request and overdraft request, not the credit check and not a review

Story: S14
Date: 2026-11-24
Default taken: the search text of a task or case of a loan request or an overdraft request holds the customer name, the customer number, the case number and the phone number twice, as the bank keeps it (`+43 1 5550 0001`) and without the separators (`+43155500001`), because a customer says it either way. The credit check and the portfolio review do not hold a phone number: section 4 says personal data goes only to the systems which need it for their job, and neither the credit agency nor the register of paid-out loans does. Their search text has name, customer number and the numbers of the cases and of the loan account. The search text of the review as a case is its number and its kind; the loans are found through the tasks, which carry name, customer number, loan account number and review number.
Why this default: AC-49 asks for the tasks of the loan request; copying the phone into two more modules would break the rule on personal data.
Answer: The requirement now says (11.2, "Search"): the phone number finds the tasks and cases of loan requests and overdraft requests; credit checks and portfolio reviews do not hold it, because of the rule on personal data. The default taken matches it.

## ASK-048 The answer of a credit check is matched by loan account number, customer number and case number

Story: S14
Date: 2026-11-24
Default taken: `CreditCheckRequest` and `CreditChecked` carry the loan account number (`null` for a loan request and an overdraft request, which ask about no loan account), the answer carries what the request carried. The review takes an answer when its asker is `PORTFOLIO_REVIEW`, the case number names its review, and the loan account number and the customer number are those of a loan which waits for a score. It no longer needs the number of the credit check. A loan request and an overdraft request match as before (asker, case number, credit check number); the credit check did not change for them.
Why this default: section 10 lists the loan account number in the request and the answer; a credit check number is the credit check's own and says nothing about the loan.
Answer: Accepted.

## ASK-049 The cron of the scheduled review runs in Vienna time because the service sets the time zone of the machine

Story: S14
Date: 2026-11-24
Default taken: `ReviewSchedule` sets the default time zone of the JVM to `loan-maintenance.zone` (Europe/Vienna) when it is created, before the model is deployed. Camunda 7 reads a cron expression of a timer in the zone of the machine and has no way to name another (`CronTimer` uses `ZoneId.systemDefault()`), so this is the only way to get 06:00 in Vienna without naming the BPMS in the module. It changes the zone of the whole service, which is what section 4 asks for in any case. This replaces the advice of the earlier note to start the JVM with `-Duser.timezone`.
Why this default: all times are Vienna time (section 4). The test asks the engine's own timer for the next start, winter and summer, with the machine set to UTC.
Answer: Accepted for this build. VanillaBP will let a timer run in a time zone the service names, so the service will not have to change the time zone of the whole machine.

## ASK-050 Read access of people who worked on a task is the list of admitted users, and a test directory lets people leave a group

Story: S14
Date: 2026-11-24
Default taken: the mechanism was there since the first forms: every report of a task carries the editors of the task as `admittedUsers` (the cockpit lets them open it), and the form endpoints let an editor read after the task is done (`UserTaskAccess`, `editable` is false). The story proves it for "Assess risk" with `bob`, who leaves `RISK_TEAM` (the user directory of the tests got `leaves(user, group)`): he reads the form, completing is refused with 403, and the report names him. Whoever never worked on it and is in no group of it (`dave`) gets 403.
Why this default: no code was missing, only the proof of AC-47 with a real change of the groups.
Answer: Accepted.

## ASK-051 The scenario "Loan at risk" registers a loan of Jane Roe with the message "Loan paid out", paid out 13 months ago

Story: S15
Date: 2026-11-24
Default taken: the driver of `loan-maintenance` publishes the message `LoanPaidOut` of `loan-modules-api` as an event of Spring, which is the path `loan-approval` uses when it pays a loan out (`LoanOfJaneRoe`, a loan of 25,000.00 EUR, score 820, payout date 13 months before today, a new loan account number and loan request number for each call). Then a risk manager starts a review, which takes the loan, the simulated agency gives Jane Roe 480, and "Assess loan at risk" opens. The driver does not drive a real loan to payout for this: a loan which is paid out today would not be due for a review for 12 months, so the review would never take it, and the payout date of a real loan is the day of the payout. The driver knows the shared message and not the register, the module or its data. This replaces the default of ASK-040.
Why this default: the way the task allowed (the shared interaction path) is the one which brings a loan into the register without a way around the agreed message, and it is the only one which makes the loan due.
Answer: Accepted.

## ASK-052 The demo scenarios are GET endpoints below /demo-scenarios, in a module of their own, without a login

Story: S15
Date: 2026-11-24
Default taken: the module `demo-scenarios` (client, server, controller) holds the OpenAPI file `demo-scenarios.yaml`, the generated interface and client, the controller, and the interface `StartableScenarios` which each process driver implements for its scenarios; the drivers of both workflow modules bring their scenarios, so one list holds the eleven points, and the application with only `loan-approval` lists ten. `GET /demo-scenarios` lists them, `GET /demo-scenarios/{name}` starts a new case and answers when it stands there (404 unknown name, 409 refused by the business, 500 not reached with the reason). The path is not below `/loan-approval/api` and `/loan-maintenance/api`, so it needs no login: a tester opens it in the browser. The controller exists only with the property `process-driver.enabled` and a driver on the classpath (Maven profile `test-driver`), the URLs are written into the log when the server is up. The profile `demo` of the application sets `process-driver.enabled`, the short durations (agency 15 seconds, reminder 20 seconds, missing documents 3 minutes, withdrawal period 2 and 4 minutes, payout run every minute, contract valid 10 minutes) and brings `local` (all systems simulated) with it as a profile group.
Why this default: the skill makes every endpoint of a blueprint a GET, also the driver's; one list across two modules needs a place which knows neither module; the durations of a demo must leave the case at its point long enough to look at it.
Answer: Accepted.

## ASK-053 A scenario leaves its case standing, and some scenarios disturb the others

Story: S15
Date: 2026-11-24
Default taken: a call never touches the case of an earlier call, with two exceptions the real process makes unavoidable. First, "Check contract open" and later states publish the interest rates through the simulated treasury, which releases every loan request which waits for them, so a case of "Waiting for interest rates" from an earlier call moves on. Second, only one requested portfolio review may run (9.2), so a call of "Loan at risk" first takes the review of an earlier call of the same scenario to its end (a risk analyst decides "No action", the report is sent) and then starts the new one. A review which somebody else started is not touched: the call answers 409 with the message of the bank. A case of the demo ends by itself as the real one does, for example after the withdrawal period of the profile `demo`.
Why this default: the scenarios start real cases through the real steps; changing what the treasury does or ending a review by a way around the process would make them unreal.
Answer: Accepted.

## ASK-054 The deployed models differ from the models of the business in two places, and the pools are back

Story: S16
Date: 2026-11-24
Default taken: a test (`DeployedModelsHoldTheBusinessModelsTest` in loan-approval, `DeployedModelHoldsTheBusinessModelTest` in loan-maintenance) compares every deployed model with the business file, kept in the test resources: every element, flow, pool and message flow by id, name, kind, event definitions with the names of their message, signal, error or escalation, multiple instances, boundary events, called models and who connects to whom. The accepted differences are an explicit list with a reason in the test: (1) the technical steps "Record risk class" and "Record granted limit", which write the result of a decision table so that the gateway can read it, with the flow ids F13a and F3a and the flows F14 and F4 which now start at the technical step; (2) the section "Assess risk" in the order of ASK-023 (flows A1, A2, A4, A5 and the second end event of the business file, which the section no longer needs). Nothing else is missing. The first comparison found one real omission: the deployed copies had dropped the collaboration (the pools of the credit agency, partner banks, e-signature service and the requesting case, and their message flows). They are restored in the four models, with their drawing. The engine ignores them, the tests of all modules pass with them.
Why this default: the business file is the contract; a technical step or a reordered section is a decision of the implementation, and it is on a list, so no new difference passes unseen.
Answer: Accepted. The business model of "Assess risk" now has the order of ASK-023, so the second difference on the list goes away. Only the technical steps "Record risk class" and "Record granted limit" stay.

## ASK-055 Which models version the service keeps, and how the test proves it

Story: S16
Date: 2026-11-24
Default taken: the engine counts the version of a model; a running case keeps the version it started on, and nothing is migrated. The rules a case started with (amounts, durations, partner banks, risk class, rates) are on the case (ASK-024, ASK-029, ASK-032), so a changed configuration does not reach a running case either. No `@WorkflowTask` method is split by version, because no deployed behaviour of this build has two versions: the blueprint's second method per version has no use until a later change makes one. The test `RunningCaseKeepsItsModelWhenANewVersionIsDeployedIT` in `application` starts the application twice on one database: the first start deploys the models with a comment in front of `loan_approval` (version 1) and takes a loan request to "Call customer"; the second start deploys the models of the build (version 2), reports the one case on an older version in its start notice, starts another case on version 2, and withdraws both: the message reaches the old instance, and both end on their own version.
Why this default: the requirement asks that a running case keeps its rules and its model; the blueprint's code part answers a changed task behaviour, which this build does not have.
Answer: Accepted.

## ASK-056 Coverage is measured in instructions, per part, in one module at the end of the build

Story: S16
Date: 2026-11-24
Default taken: the testing skill says instructions, the story text says lines. The gate counts instructions (the skill is the rule). The module `coverage` is the last module of the build. It is a dependency of every module with code of its own and writes one aggregated report from the execution data of all of them (workflow modules, application, drivers, demo scenarios, and the simulator, which runs in its own process with the agent given on its command line). A test reads the report and breaks the build when one part of the service (workflow module loan-approval, workflow module loan-maintenance, each port with its adapter, the messages between the modules, the simulator, the demo scenarios, the process drivers, the application) has less than `coverage.minimum` (85) percent of the instructions run, when a class of the report belongs to no part, when a part has no class in the report, and when a source file is in no part. The tools of the tests (`test-support`) are the one written exception. Both workflow modules keep their own check of 85 percent as well. Entities of the workflow modules (`model` packages) stay out of the reports, as before.
Why this default: the ports and adapters have no tests of their own, they are run by the integration tests of the modules, so only a report over all modules can say whether they are covered.
Answer: Accepted.

## ASK-057 The start with the drivers needs their libraries at run time, and the advice of VanillaBP at the start stays visible

Story: S16
Date: 2026-11-24
Default taken: (1) The command of the demo (`mvn -Pcamunda7,test-driver -pl application spring-boot:run`) did not start: the application names `test-support`, the client of loan-maintenance, the client of the demo scenarios and the client of the cockpit simulator with the scope `test`, and a direct dependency beats the one the drivers bring. The profile `test-driver` names the four again without a scope; a production build never has the profile. (2) The report of VanillaBP at the start (three advice items about expressions in the models, one about the short poll interval of the outbox) and two warnings of the engine ("`riskClass` and `grantedLimit` are not shared with the engine") are not silenced with `accept-expressions-in-the-model`. The conditions of the models are the conditions of the business, and the values reach the engine as parameters of the technical steps "Record risk class" and "Record granted limit"; `RiskClassDecisionIT`, `LoanPaidOutIT` and `OverdraftLimitDecisionIT` prove that the conditions see them. The README names the messages. (3) The title of a case is rendered with the context of every task, and the contexts of "Call customer", "Approve loan" and "Check document" lacked `loanRequestNumber` (and the amount): the log showed an error for every such task. The three contexts carry it now, and `EveryTaskTitleContextCarriesWhatTheCaseTitleNeedsTest` reads the names from the templates.
Why this default: the start with the drivers is the documented way to see the scenarios; advice which is true should not be hidden by a switch the team has not decided on.
Answer: Accepted for this build.

## ASK-058 The dev shell runs against the Java dev shell simulator of the cockpit, not the TypeScript one

Story: S17
Date: 2026-11-24
Default taken: the real service reports to the Java dev shell simulator (`io.vanillabp.businesscockpit:dev-shell-simulator` in the cockpit library version of this project, the runnable application the creator skill describes), started from a small Maven module `dev-shell/simulator` of this project with the users of the bank, on port 8078. The TypeScript simulator of the cockpit repository (`business-cockpit/e2e/simulator`) is not used for development. The simulator of the surrounding systems stays on port 8079; the browser tests of the dev shells answer the network themselves (`page.route`), they need neither simulator.
Why this default: the skill says the workflow module runs unchanged against the dev shell simulator, which is a Java application speaking the BPMS API (`/bpms/api/v1_1`) with a real H2 store; the TypeScript one is made for the end-to-end tests of the cockpit repository, has its own fixed test users (clerk, john, jane, joe with other groups) and no `users.yaml`, and lives outside this project. The Java simulator takes the users of the bank (alice, bob, carol and so on, with their groups) from one configuration file, so a form shows what the role sees, and its version equals the cockpit library version of this project.
Answer: Accepted.

## ASK-059 The dev shell package gets an extension for own pages; it is republished to the local registry

Story: S17b
Date: 2026-11-24
Default taken: `@example/bc-dev-shell-vue` has no way to add a page to the start page, but the page "Process driver" must be linked from it and the lists have no place either. The package in `business-cockpit/packages/bc-dev-shell-vue` gets the option `pages` (generic: id, texts in de/en/fr, component) and exported helpers, with unit tests, and is published again to the local registry (version unchanged, 0.1.0-SNAPSHOT). The skill says to add the page to the dev shell of the cockpit and not to build a dev shell of its own.
Why this default: a copy of the shell in this project would drift from the cockpit's; a generic option is what any module with a driver needs.
Answer: Accepted for this build. The dev shell of the Business Cockpit will get a way to add pages of a module, so nobody has to change the package and publish it again.

## ASK-060 Ports and one start command

Story: S17
Date: 2026-11-24
Default taken: dev shell simulator 8078, simulator of the surrounding systems 8079 (as before), the cockpit stays on 8080 and is not needed, the service 9080, the dev server of loan-approval-ui 5201 and of loan-maintenance-ui 5202 (strict ports). `tools/dev-shell.sh` (start, stop, status) is the one command; it starts nothing when a port is taken and names the port.
Why this default: 8079 is taken by the surrounding simulator, and the dev shell simulator may be left running next to the real cockpit on 8080.
Answer: Accepted.

## ASK-061 One GET with optional parameters per scenario, unknown ones refused

Story: S18
Date: 2026-11-24
Default taken: the operation `GET /demo-scenarios/{name}` declares every parameter any scenario knows as an optional query parameter; the list says which ones a scenario takes with type, default and range; a parameter the scenario does not take, even one the file knows, is refused with 400 naming it. Names of parameters unknown to the whole file are refused the same way.
Why this default: the skill wants every endpoint to be a GET callable in a browser, and an OpenAPI file cannot declare parameters per value of a path variable.
Answer: Accepted.

## ASK-062 List columns have no part to draw; the dev shell shows them on a page of its own

Story: S17b
Date: 2026-11-24
Default taken: the data entries `UserTaskList` and `WorkflowList` return column definitions, no web component. The creator reference says the dev shell needs no lists. To reach every part, a page "Columns of the lists" (own page of the module, S17b) asks the two data entries for the tasks and cases of the simulator and shows what comes back as a table.
Why this default: the columns are a part of the module that has no other place to be looked at, and the page costs one component.
Answer: Accepted for this build. The dev shell of the Business Cockpit will show the list columns of a module by itself.

## ASK-063 The visual entries keep naming their own component; the map of names is for the dev shell

Story: S17
Date: 2026-11-24
Default taken: `src/visual/components-by-name.ts` maps every web component name to its Vue component and is used by the dev shell. The visual entries do not import it, each one still defines its one component. The tests of the dev shell draw every part through the map, so a part missing from it fails there.
Why this default: step 4 says the entries use the map. One map imported by every entry makes esbuild share all thirteen components in one chunk, and the cockpit would load every part whenever it needs one, which the module's own rule (a user without the right group loads no file of the module, a form is loaded only when it is shown) forbids. The map is a second list of the same names, which is the price.
Answer: Accepted for this build. The skill will show how the dev shell reaches every part without all visual entries sharing one chunk.

## ASK-065 The answer of a scenario names the case by its business id, because the module does not know the workflow id

Story: S18
Date: 2026-11-24
Default taken: `caseId` of the answer is the id by which the cockpit lists the case, its business id, which is the loan request number or the portfolio review number (the id of the aggregate). The workflow id which the BPMS reports (a UUID of the engine) is not known to the workflow modules: the SPI hands the module only the user task id (`@TaskId`, `details.getId()`), and a module has no access to the engine. The test proves that the cockpit's list finds the case with `caseId` (`businessIds`) and that the report of the user task carries it as `businessId`. The `userTaskId` is the id the module reported: the test reads the last report of that id from the simulated cockpit, which exists only under the id the adapter reported.
Why this default: nothing in the module, the SPI or the generated client yields the workflow id, and adding it would mean storing it in the aggregates of both modules from the details provider (a change of the model and the database) for the sake of a demo call. If the dev shell page needs the cockpit's internal id of the case, it can ask the list API with the `businessIds` filter.
Answer: Accepted.

## ASK-066 What each scenario offers as parameters

Story: S18
Date: 2026-11-24
Default taken: the parameters are `customerNumber`, `amount`, `termMonths` and `purpose`, each only where the point survives it. `call-customer-open`, `documents-being-checked` and `waiting-for-missing-documents` stop before the credit check and offer all four (customers C-100001 to C-100006 and C-100008, the ones of Alice; amount 1,000.00 to 99,999.99, default 25,000.00). `manual-rating-open` and `waiting-for-interest-rates` offer no customer (the step chooses the one the point needs). `approval-open`, `check-contract-open` and `withdrawal-period` offer amount from 10,000.00 (below it the risk class is LOW and no assessment opens, which these chains need) to 99,999.99. `risk-assessment-open` and `waiting-for-partner-banks` offer amount from 100,000.00 to 250,000.00, default 150,000.00 (the very large loan with all four documents, as before). Term 12 to 120 months (default 60) and purpose up to 200 characters (default "A new kitchen") for every loan request scenario. `loan-at-risk` takes none. The driver repeats the module's limits as constants, the tests run every extreme of them against the module.
Why this default: the ranges are what the steps and the process rules really accept; a wider range would end in a 500 half way through the steps.
Answer: Accepted.

## ASK-067 The module loan-maintenance lists itself for RISK_MANAGERS only, but the task is for RISK_TEAM

Story: S20
Date: 2026-11-24
Default taken: nothing changed in the module (finished story, Java). The dev shell opens the form for a member of RISK_TEAM by the link of the task, which the module serves; the tests use bob for the form and grace for the header button and the case page.
Why this default: the by-hand run showed that the module is listed (`LoanMaintenanceModuleDetails`) for RISK_MANAGERS only, while the user task has the candidate group RISK_TEAM and the form answers 403 to a risk manager who is no member (`ReviewTaskFormController`). In the cockpit the team member would get no module listed, so no form is loaded for the task they must work on. The decision is whether the module lists itself for RISK_TEAM too (then the header button stays hidden for them by the check in the data entry `Header`), or the task is for RISK_MANAGERS.
Answer: The default was wrong: a user with a task of the module must load the module. The module lists every group of the new table in section 3; the header buttons keep their own check (feature role).

## ASK-068 The scenario "Loan at risk" hung after a restart with a review left open

Story: S21
Date: 2026-11-24
Default taken: nothing changed in the code. The by-hand run of `tools/dev-shell.sh` against the folder `application/data` which earlier by-hand runs had left (several portfolio reviews, one left open) did not answer `GET /demo-scenarios/loan-at-risk` for more than 90 seconds, and the second end-to-end run did the same against the database of the first run (which had left a review open, and the restarted service has forgotten it); the log of the service showed the loan entering the register and nothing after it, and the next call answered 409 ("A requested portfolio review is still running"). After the folder was moved away, the scenario worked (twice in a row in one run, and in the third run from a fresh folder) (the second call took the first review to its end) and the three scenarios of the end-to-end run all reached their task. The README says to stop and remove `application/data` when the scenario does not come back. At the end of the story the folder was removed.
Why this default: the cause is not found (the driver's wait ends in a timeout with a reason, but the call was cut off by the client before it answered, so the reason was not seen; the log is at info level). It is the driver of a finished story (S16), and a restart loses the list of reviews the scenario left open, which is a likely part of it. A fix would be to keep that list in the database or to let the scenario find the open review through the module's API; neither is a change for the last story.
Answer: Accepted for this build.
