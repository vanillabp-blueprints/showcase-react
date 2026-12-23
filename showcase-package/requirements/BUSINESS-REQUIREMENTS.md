# Loans and overdrafts: business requirements

This document describes what the loan service of a retail bank must do. It is written for the
product owner and for the developer. It says what happens, who does it, and which rules apply.
It does not say how to build it.

The bank in this document is fictional. All names of people, customers and partner banks are
made up.

Contents:

1. [Scope](#1-scope)
2. [The service at a glance](#2-the-service-at-a-glance)
3. [Roles and groups](#3-roles-and-groups)
4. [General rules](#4-general-rules)
5. [Loan request](#5-loan-request)
6. [Document check](#6-document-check)
7. [Credit check](#7-credit-check)
8. [Overdraft request](#8-overdraft-request)
9. [Portfolio review](#9-portfolio-review)
10. [How the two modules work together](#10-how-the-two-modules-work-together)
11. [Working in the Business Cockpit](#11-working-in-the-business-cockpit)
12. [Surrounding systems](#12-surrounding-systems)
13. [Simulated systems, test data and demo scenarios](#13-simulated-systems-test-data-and-demo-scenarios)
14. [Volumes](#14-volumes)
15. [Acceptance criteria](#15-acceptance-criteria)
16. [Glossary](#16-glossary)
17. [Appendix: what this story leaves out, and why](#17-appendix-what-this-story-leaves-out-and-why)

## 1. Scope

Customers of the bank ask their advisor for a loan or for an overdraft on their current account.
The bank checks the customer, decides, and pays the loan out or sets the overdraft limit. Later,
the bank reviews the loans it has paid out, to find loans whose risk has grown.

The people who work on these cases use the bank's Business Cockpit. The cockpit already exists. It
shows every person the tasks they may work on and the cases they may look at. This service brings
its own forms, task details, case pages and buttons into that cockpit. It does not build a cockpit
of its own.

In scope:

- loan requests from 1,000 EUR to 250,000 EUR, for private customers, one borrower per loan,
- overdraft requests from 500 EUR to 10,000 EUR,
- the credit check that both of them use,
- the monthly portfolio review of paid-out loans, and a review on request,
- the parts of the Business Cockpit for all of the above.

Out of scope: repayment of loans, changes to a loan after payout, business customers, other
currencies than EUR, public holidays (a working day is Monday to Friday).

## 2. The service at a glance

One service with two modules:

| Module             | What it does                                                            | Processes                                                      |
|--------------------|-------------------------------------------------------------------------|----------------------------------------------------------------|
| `loan-approval`    | Takes loan and overdraft requests and decides them. Runs credit checks. | Loan approval, Document check, Credit check, Overdraft request |
| `loan-maintenance` | Keeps the register of paid-out loans and reviews them.                  | Portfolio review                                               |

The business process models are in the folder `bpmn/` of this package:

| File                     | Process           | Module             | What it shows                                                          |
|--------------------------|-------------------|--------------------|------------------------------------------------------------------------|
| `loan_approval.bpmn`     | Loan approval     | `loan-approval`    | A loan request from the start to payout, rejection or withdrawal       |
| `document_check.bpmn`    | Document check    | `loan-approval`    | The check of the documents, a section of the loan approval             |
| `credit_check.bpmn`      | Credit check      | `loan-approval`    | A credit check, a case of its own, used by three other processes       |
| `overdraft_request.bpmn` | Overdraft request | `loan-approval`    | An overdraft request from the start to the limit being set or rejected |
| `portfolio_review.bpmn`  | Portfolio review  | `loan-maintenance` | A review of paid-out loans                                             |

The models are business models. Every task, event, gateway and flow label in them is named as in
this document. Where a model and this document seem to disagree, this document describes the
rule, and the model shows the order.

The pools "Credit check", "Partner bank", "E-signature service", "Credit agency" and "Requesting
case" in the models are drawn closed. They show who the process talks to, not what happens there.

## 3. Roles and groups

Every person belongs to one or more groups. A group decides what a person may see and do.

| Group           | Role              | May                                                                                               |
|-----------------|-------------------|---------------------------------------------------------------------------------------------------|
| `ADVISORS`      | Advisor           | request loans and overdrafts, call customers, register missing documents, withdraw a loan request |
| `TEAM_LEADS`    | Team lead         | everything an advisor may see; hand a loan request to another advisor; withdraw a loan request    |
| `BACK_OFFICE`   | Back office clerk | check documents, check signed contracts, register missing documents                               |
| `RISK_TEAM`     | Risk analyst      | assess the risk of loans, rate customers manually, assess loans at risk                           |
| `APPROVERS`     | Approver          | approve or reject loans                                                                           |
| `RISK_MANAGERS` | Risk manager      | start a portfolio review, look at portfolio reviews                                               |

Who sees which cases in the cockpit:

| Case              | Visible to                                                        |
|-------------------|-------------------------------------------------------------------|
| Loan request      | `ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS` |
| Overdraft request | `ADVISORS`, `TEAM_LEADS`, `RISK_TEAM`                             |
| Credit check      | `RISK_TEAM`, `RISK_MANAGERS`                                      |
| Portfolio review  | `RISK_MANAGERS`, `RISK_TEAM`                                      |

Which groups work with which module:

| Module             | Groups                                                                             |
|--------------------|------------------------------------------------------------------------------------|
| `loan-approval`    | `ADVISORS`, `TEAM_LEADS`, `BACK_OFFICE`, `RISK_TEAM`, `APPROVERS`, `RISK_MANAGERS` |
| `loan-maintenance` | `RISK_MANAGERS`, `RISK_TEAM`                                                       |

Everybody who has a task, a case or a button of a module works with that module. So
`RISK_MANAGERS` work with `loan-approval` because they may look at credit checks, and `RISK_TEAM`
works with `loan-maintenance` because it assesses loans at risk. The buttons in the cockpit header
stay limited to their own groups (11.6): a risk analyst does not see **Start portfolio review**.

Test users for development and demos (fictional):

| User    | Name         | Groups                   |
|---------|--------------|--------------------------|
| `alice` | Alice Adler  | `ADVISORS`               |
| `erin`  | Erin Engel   | `ADVISORS`               |
| `lea`   | Lea Lang     | `TEAM_LEADS`             |
| `frank` | Frank Fink   | `BACK_OFFICE`            |
| `bob`   | Bob Berger   | `RISK_TEAM`              |
| `carol` | Carol Cerny  | `RISK_TEAM`, `APPROVERS` |
| `dave`  | Dave Doppler | `APPROVERS`              |
| `grace` | Grace Gruber | `RISK_MANAGERS`          |
| `john`  | John Jaeger  | none                     |

`john` has no group. He sees no task, no case and no button of this service.

## 4. General rules

**Time.** All times are Vienna time (Europe/Vienna). "N days" always means N calendar days,
counted from the moment named. A working day is Monday to Friday.

**Money.** All amounts are EUR with two decimals. The cockpit shows them with a thousands
separator, for example `25,000.00 EUR` in English and `25.000,00 EUR` in German.

**Case numbers.** Each case gets a number that people can read and say on the phone:

| Case              | Format                 | Example          |
|-------------------|------------------------|------------------|
| Loan request      | `LR-<year>-<6 digits>` | `LR-2026-000123` |
| Overdraft request | `OD-<year>-<6 digits>` | `OD-2026-000042` |
| Credit check      | `CC-<year>-<6 digits>` | `CC-2026-004711` |
| Portfolio review  | `PR-<year>-<6 digits>` | `PR-2026-000007` |

A loan account gets its number from core banking at payout, for example `LA-0004471182`.

**Languages.** People work in English or German. Every text this service brings into the cockpit
exists in both languages: task titles, case titles, forms, case pages, buttons and messages.
English is the default.

**Who did it.** Every action records who did it and when: requesting, completing a task, a call
that did not reach the customer, a change of the advisor, a withdrawal, registering documents,
starting a review. A scheduled portfolio review, and every step it causes (for example its credit
checks), is done by "the system", because no person started it. The cockpit does not notify a
person about a task or case change that the same person caused.

**History of changes.** The bank must be able to show every state a case ever had, with who
caused the change and when. The case page shows this history.

**Personal data.** Customer data (name, birth date, address, phone, e-mail) is kept by this
service and sent only to the systems that need it for their job. It is not copied anywhere else.

**Rule changes.** The bank changes rules from time to time, for example a threshold or a deadline.
A case that has already started keeps the rules it started with, until it ends. A changed rule
applies to new cases only. The same holds when a process model changes: running cases finish on
the model they started on.

**Decisions.** Every decision in the models has exactly one outcome for every case. Where a value
the decision needs is missing, the path that spends no money and commits to nothing applies.

**A system that does not answer is not a business outcome.** If a surrounding system cannot be
reached or fails, the service tries again later. Nobody in the business has to act, and the case
does not change its path. Operations sees the problem. Only an answer of a system (for example a
refusal or a score that is too low) changes the path of a case.

**Repeated messages.** A surrounding system may send the same answer twice. The second one changes
nothing. A button pressed twice, or a link opened twice, changes nothing the second time either.

**Ended cases.** When a case ends, its case page shows when it ended and its final status. A case
that operations had to cancel by hand shows as cancelled in the cockpit. Its status stays what it
was at that moment, so everybody can see where it stopped.

## 5. Loan request

Model: `loan_approval.bpmn`. Module: `loan-approval`.

### 5.1 Starting a loan request

An advisor starts a loan request in the cockpit with the button **Request a loan** in the header.
Only members of `ADVISORS` see this button. It opens the form "Request a loan":

| Field               | Rule                                                                                                                                                                      |
|---------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Customer number     | required, format `C-` and 6 digits. The form shows the customer's name once it is found in core banking. Unknown number: message "There is no customer with this number." |
| Amount              | required, 1,000.00 to 250,000.00 EUR                                                                                                                                      |
| Term                | required, 12 to 120 months                                                                                                                                                |
| Purpose             | required, free text, at most 200 characters                                                                                                                               |
| Documents handed in | at least one row; each row has a document type and the reference number in the bank's document archive                                                                    |

Document types: `Identity document`, `Proof of income`, `Bank statements`, `Collateral document`.

When the advisor presses **Request**, the service:

1. reads the customer from core banking (name, birth date, address, phone, e-mail, preferred
   language, current accounts, advisor),
2. creates the loan request with a new loan request number,
3. sets the promised answer date: 5 days after the request,
4. starts the process at "Loan requested",
5. shows the loan request number to the advisor.

The case appears in the case list at once. The customer's advisor (from core banking) is the
advisor of the case. This may be another person than the one who requested it.

### 5.2 Steps

The table lists every step in the order of the model. "Task" means a person does it in the
cockpit. "Automatic" means the service does it.

| Step (name in the model)           | Kind                           | Who                    | What happens                                                                                                                                   |
|------------------------------------|--------------------------------|------------------------|------------------------------------------------------------------------------------------------------------------------------------------------|
| Loan requested                     | start                          | advisor                | See 5.1.                                                                                                                                       |
| Call customer                      | task                           | advisor of the case    | The advisor calls the customer to confirm the request and the consent to the credit check. See 11.3.                                           |
| Advisor changed                    | message                        | team lead              | A team lead hands the case to another advisor while "Call customer" is open. The open call task ends, and a new one opens for the new advisor. |
| Check documents                    | section                        | back office            | The documents are checked. See [6](#6-document-check).                                                                                         |
| Documents missing                  | error                          |                        | The document check found missing or rejected documents.                                                                                        |
| Request missing documents          | automatic                      |                        | Letter `MISSING_DOCUMENTS_REQUESTED` to the customer, naming the missing document types and the reasons.                                       |
| Documents back in time?            | wait                           |                        | Waits for one of: "Missing documents received" or "14 days".                                                                                   |
| Missing documents received         | message                        | advisor or back office | Somebody registers the new documents on the case page (action "Register missing documents"). The documents are checked again.                  |
| 14 days                            | timer                          |                        | 14 days after the letter "Request missing documents", no new documents.                                                                        |
| Send closing letter                | automatic                      |                        | Letter `LOAN_REQUEST_CLOSED_INCOMPLETE` to the customer.                                                                                       |
| Loan request incomplete            | end                            |                        | Status `Incomplete`.                                                                                                                           |
| Request credit check               | automatic                      |                        | Asks for a credit check of the customer. See [7](#7-credit-check).                                                                             |
| Credit check finished              | message                        |                        | The score of the credit check arrives.                                                                                                         |
| Determine risk class               | automatic                      |                        | Decision table 5.3.                                                                                                                            |
| Risk class?                        | decision                       |                        | `low`: no risk assessment, no approval. `medium or high`: "Assess risk". `reject`: "Send rejection letter".                                    |
| Assess risk                        | section                        | risk team              | Starts with the decision "Very large loan?" and its escalation, then the task "Assess risk".                                                   |
| Very large loan?                   | decision                       |                        | `yes` when the amount is 100,000.00 EUR or more.                                                                                               |
| Very large loan                    | escalation                     |                        | The head of lending must know. The task "Assess risk" opens right after, so the risk assessment goes on at the same time.                      |
| Inform head of lending             | automatic                      |                        | Mail `HEAD_OF_LENDING_VERY_LARGE_LOAN` to the mailbox `HEAD_OF_LENDING`.                                                                       |
| Assess risk (task)                 | task                           | risk team              | A risk analyst assesses the risk and gives a recommendation. See 11.3.                                                                         |
| Approve loan                       | task                           | approver               | An approver decides. See four eyes in 11.4.                                                                                                    |
| Approved?                          | decision                       |                        | As the approver decided.                                                                                                                       |
| Send rejection letter              | automatic                      |                        | Letter `LOAN_REJECTED` with the reason: `CREDIT_SCORE_TOO_LOW`, `NOT_APPROVED` or `NO_PARTNER_BANK`.                                           |
| Loan rejected                      | end                            |                        | Status `Rejected`.                                                                                                                             |
| Partner share needed?              | decision                       |                        | `yes` when the amount is 100,000.00 EUR or more. See 5.4.                                                                                      |
| Get partner offer                  | section, once per partner bank |                        | Runs for every active partner bank at the same time. See 5.4.                                                                                  |
| Choose best offer                  | automatic                      |                        | Picks the valid offer with the lowest funding margin. On a tie, the offer that came first.                                                     |
| Offer found?                       | decision                       |                        | `no` when no partner bank made a valid offer.                                                                                                  |
| Interest rates published           | broadcast                      |                        | Waits for the next publication of the interest rates by treasury. See 5.5.                                                                     |
| Prepare loan offer                 | automatic                      |                        | Sets the interest rate and the monthly instalment. See 5.5.                                                                                    |
| Send contract for signing          | automatic                      |                        | Creates the contract and sends it to the e-signature service. The customer signs by e-mail.                                                    |
| Customer's answer?                 | wait                           |                        | Waits for one of: "Contract signed", "Contract declined", "14 days".                                                                           |
| Contract signed                    | message                        |                        | The e-signature service reports the signature. The signing date is kept.                                                                       |
| Contract declined                  | message                        |                        | The customer declined to sign.                                                                                                                 |
| Customer declined                  | end                            |                        | Status `Customer declined`.                                                                                                                    |
| 14 days (offer)                    | timer                          |                        | 14 days after "Send contract for signing", no answer. The envelope is voided.                                                                  |
| Send offer expired letter          | automatic                      |                        | Letter `OFFER_EXPIRED` to the customer.                                                                                                        |
| Offer expired                      | end                            |                        | Status `Offer expired`.                                                                                                                        |
| Check contract                     | task                           | back office            | A clerk checks the signed contract. See 11.3.                                                                                                  |
| Send contract copy                 | automatic, one after the other |                        | One copy to the customer. One more copy to the chosen partner bank, if there is one. Letter `CONTRACT_COPY`.                                   |
| Withdrawal period over             | timer                          |                        | 14 days after the signing date. 28 days for a large loan (10,000.00 EUR or more).                                                              |
| Next payout run                    | timer                          |                        | The next payout run: every working day at 16:00.                                                                                               |
| Pay out loan                       | automatic                      |                        | Core banking opens the loan account and pays the amount to the customer's first current account.                                               |
| Register loan for portfolio review | automatic                      |                        | Tells the module `loan-maintenance` about the paid-out loan. See 10.                                                                           |
| Loan paid out                      | end                            |                        | Status `Paid out`.                                                                                                                             |

### 5.3 Risk class

The decision table "Determine risk class" uses the credit score (0 to 1000, higher is better) and
the amount. The table must be readable and changeable by the business, apart from the code.

| Score       | Amount below 10,000.00 | 10,000.00 to 99,999.99 | 100,000.00 or more |
|-------------|------------------------|------------------------|--------------------|
| 750 to 1000 | `LOW`                  | `LOW`                  | `MEDIUM`           |
| 600 to 749  | `LOW`                  | `MEDIUM`               | `HIGH`             |
| 400 to 599  | `MEDIUM`               | `HIGH`                 | `HIGH`             |
| 0 to 399    | `REJECT`               | `REJECT`               | `REJECT`           |

What the risk class means:

| Risk class | Flow in "Risk class?" | Risk assessment          | Approval |
|------------|-----------------------|--------------------------|----------|
| `LOW`      | `low`                 | no                       | no       |
| `MEDIUM`   | `medium or high`      | yes                      | yes      |
| `HIGH`     | `medium or high`      | yes, collateral required | yes      |
| `REJECT`   | `reject`              | no                       | no       |

The risk class also decides the interest rate (5.5).

### 5.4 Partner banks

The bank keeps half of a very large loan (100,000.00 EUR or more) only if a partner bank takes the
other half. The bank works with three partner banks:

| Id         | Name               |
|------------|--------------------|
| `PB-NORTH` | North Partner Bank |
| `PB-SOUTH` | South Partner Bank |
| `PB-EAST`  | East Partner Bank  |

A partner bank can be set inactive in the configuration. Only active partner banks are asked.

"Get partner offer" runs once per active partner bank, all at the same time:

1. **Request partner offer**: asks the partner bank to take a share of half the amount. Sends the
   amount, the term, the risk class and the score.
2. **Wait for partner answer**: the partner bank answers with an offer (funding margin, share,
   valid until) or a refusal.
3. **2 days** after the request, if there is no answer yet: **Remind partner bank**. The partner
   bank can still answer afterwards. Only one reminder per partner bank.
4. **3 days** after the request, if there is no answer: **Record missing answer**. A later answer
   is refused and does not count.

An offer is valid only if its share is exactly half the amount and its "valid until" date is at
least 30 days after the offer arrived. The cockpit shows each partner bank's answer on the case
page, including refusals and missing answers.

### 5.5 Interest rate and offer

Treasury publishes the interest rates every working day at about 10:00. A publication has one rate
per risk class and term band:

| Risk class | 12 to 60 months | 61 to 120 months |
|------------|-----------------|------------------|
| `LOW`      | example 4.90 %  | example 5.20 %   |
| `MEDIUM`   | example 5.40 %  | example 5.80 %   |
| `HIGH`     | example 6.90 %  | example 7.40 %   |

The bank prices every offer with a fresh rate. So a loan request that reaches "Interest rates
published" waits for the next publication, even if a publication came earlier the same day. All
loan requests that wait go on when the publication arrives.

"Prepare loan offer" takes the rate for the risk class and term of the loan from that publication
and computes the monthly instalment as an annuity, rounded half up to the cent:

`instalment = amount × r / (1 − (1 + r)^−n)`, with `r = rate / 12 / 100` and `n = term in months`.

Example: 25,000.00 EUR, 60 months, 5.40 % gives 476.38 EUR per month.

The partner bank's funding margin does not change the customer's rate.

### 5.6 Withdrawal

The customer may withdraw the loan request at any time until the loan is paid out. The customer
tells the advisor, who uses the action **Withdraw loan request** on the case page. Members of
`ADVISORS` and `TEAM_LEADS` see the action while the case is open and the loan is not paid out.

In the model this is "Withdraw loan request", started by "Withdrawal requested":

1. Whatever the case was doing ends at once: open tasks are closed, waiting stops.
2. **Record withdrawal**: the status becomes `Withdrawn`, with who withdrew and the reason (free
   text, required). An open envelope at the e-signature service is voided.
3. **Confirm withdrawal**: letter `WITHDRAWAL_CONFIRMED` to the customer. If a partner bank had
   been chosen, it gets the same letter.
4. **Loan request withdrawn**: the case ends.

Withdrawing a case that is paid out, or has ended, is refused with the message "This loan request
can no longer be withdrawn."

Withdrawn is a business outcome. The case ended the normal way, and its status says `Withdrawn`.
It is not the same as a case that operations cancelled.

### 5.7 Statuses

The case list and the case page show the status of a loan request:

| Status                       | While                                  |
|------------------------------|----------------------------------------|
| `Requested`                  | "Call customer" is open                |
| `Checking documents`         | in "Check documents"                   |
| `Waiting for documents`      | after "Request missing documents"      |
| `Credit check`               | waiting for "Credit check finished"    |
| `Risk assessment`            | in "Assess risk"                       |
| `Waiting for approval`       | "Approve loan" is open                 |
| `Waiting for partner banks`  | in "Get partner offer"                 |
| `Waiting for interest rates` | waiting for "Interest rates published" |
| `Waiting for signature`      | waiting for the customer's answer      |
| `Checking contract`          | "Check contract" is open               |
| `Withdrawal period`          | until "Withdrawal period over"         |
| `Waiting for payout`         | until "Next payout run"                |
| `Paid out`                   | ended at "Loan paid out"               |
| `Rejected`                   | ended at "Loan rejected"               |
| `Incomplete`                 | ended at "Loan request incomplete"     |
| `Customer declined`          | ended at "Customer declined"           |
| `Offer expired`              | ended at "Offer expired"               |
| `Withdrawn`                  | ended at "Loan request withdrawn"      |

## 6. Document check

Model: `document_check.bpmn`. Module: `loan-approval`. It is a section of the loan request, not a
case of its own. Its tasks belong to the loan request case.

1. **Documents to check**: starts with the documents that are not accepted yet.
2. **Check document**: one task per document, all open at the same time. A back office clerk
   accepts or rejects the document. Rejecting needs a reason.
3. **All documents accepted?** `yes` when every checked document is accepted and every required
   document type is there. Otherwise `no`, and the section ends with **Documents missing**.

Required document types:

| Amount                 | Required                               |
|------------------------|----------------------------------------|
| every loan             | `Identity document`, `Proof of income` |
| 10,000.00 EUR or more  | also `Bank statements`                 |
| 100,000.00 EUR or more | also `Collateral document`             |

A document that was accepted once stays accepted. When the check runs again after "Missing
documents received", only the new documents get a task.

## 7. Credit check

Model: `credit_check.bpmn`. Module: `loan-approval`.

A credit check is a case of its own, with its own number. Three processes ask for one: loan
approval, overdraft request and portfolio review. The credit check does not know what the asking
case is about. It knows who asked (`LOAN_REQUEST`, `OVERDRAFT_REQUEST` or `PORTFOLIO_REVIEW`), the
number of the asking case, and the customer. The asking case waits until the credit check reports
its result. Only the case that asked gets the result.

| Step                    | Kind      | What happens                                                                                         |
|-------------------------|-----------|------------------------------------------------------------------------------------------------------|
| Credit check requested  | start     | Another case asks for a credit check.                                                                |
| Ask credit agency       | automatic | Asks the credit agency for a credit report and says why (see below). The agency gives its reference. |
| Agency answers in time? | wait      | Waits for one of: "Agency answer received" or "2 days".                                              |
| Agency answer received  | message   | The agency reports the score. The answer names the agency's reference and the credit check number.   |
| 2 days                  | timer     | 2 days after "Ask credit agency", no answer.                                                         |
| Rate customer manually  | task      | A risk analyst finds the score another way and enters it. See 11.3. A late agency answer is ignored. |
| Report result           | automatic | Gives the score to the case that asked.                                                              |
| Credit check finished   | end       | Status `Finished`.                                                                                   |

Statuses: `Waiting for agency`, `Manual rating`, `Finished`.

The request to the credit agency names the purpose of the inquiry, taken from who asked:
`NEW_CREDIT` for a loan request, `OVERDRAFT` for an overdraft request, `PORTFOLIO_MONITORING` for
a portfolio review. Credit agencies keep this reason with every inquiry.

If the asking case ends before the result comes (for example because the customer withdrew), the
credit check still finishes. Its result is then not used.

The case page of a credit check shows: number, customer, who asked and for which case (with a link
to that case if the user may see it), agency reference, score, source of the score (`Agency` or
`Manual`, and who rated manually).

## 8. Overdraft request

Model: `overdraft_request.bpmn`. Module: `loan-approval`.

An advisor starts it with the button **Request an overdraft** in the cockpit header. Only members
of `ADVISORS` see it. Form "Request an overdraft":

| Field           | Rule                                                                                                |
|-----------------|-----------------------------------------------------------------------------------------------------|
| Customer number | required, as for a loan request                                                                     |
| Current account | required, one of the customer's current accounts (the form offers them after the customer is found) |
| Requested limit | required, 500 to 10,000 EUR, in steps of 100 EUR                                                    |

| Step                      | Kind      | What happens                                         |
|---------------------------|-----------|------------------------------------------------------|
| Overdraft requested       | start     | See the form.                                        |
| Request credit check      | automatic | See [7](#7-credit-check).                            |
| Credit check finished     | message   | The score arrives.                                   |
| Determine overdraft limit | automatic | Decision table below.                                |
| Limit granted?            | decision  | `yes` when the granted limit is 200 EUR or more.     |
| Set limit in core banking | automatic | Sets the granted limit on the current account.       |
| Send confirmation letter  | automatic | Letter `OVERDRAFT_CONFIRMED`, see below.             |
| Overdraft set             | end       | Status `Limit set`.                                  |
| Send rejection letter     | automatic | Letter `OVERDRAFT_REJECTED`.                         |
| Overdraft rejected        | end       | Status `Rejected`.                                   |

Decision table "Determine overdraft limit". The granted limit is a share of the requested limit,
rounded down to full 100 EUR:

| Score       | Share of the requested limit |
|-------------|------------------------------|
| 750 to 1000 | 100 %                        |
| 600 to 749  | 50 %                         |
| 400 to 599  | 25 %                         |
| 0 to 399    | 0 %                          |

Examples: 1,500 EUR requested, score 680: 750 EUR, rounded down to 700 EUR. 600 EUR requested,
score 450: 150 EUR, rounded down to 100 EUR, below 200 EUR, so rejected.

A rejected overdraft request has no granted limit, even when the table found a share below
200 EUR. The letter `OVERDRAFT_CONFIRMED` names the overdraft request number, the current account
and the granted limit.

Statuses: `Credit check`, `Limit set`, `Rejected`.

An overdraft request has no task for people, apart from a manual rating in its credit check.

## 9. Portfolio review

Model: `portfolio_review.bpmn`. Module: `loan-maintenance`.

### 9.1 The loan register

The module `loan-maintenance` keeps a register of paid-out loans. A loan enters it at "Register
loan for portfolio review". Each entry holds: loan account number, loan request number, customer,
amount, term, payout date, score at payout, date of the last review, last known score, and whether
the loan is on the watch list.

### 9.2 Two ways to start

| Start event                | When                                                                    | Kind of review |
|----------------------------|-------------------------------------------------------------------------|----------------|
| Review is due              | on the first day of every month at 06:00                                | `Scheduled`    |
| Portfolio review requested | a risk manager presses **Start portfolio review** in the cockpit header | `Requested`    |

Only members of `RISK_MANAGERS` see the button. It opens a small dialog with a required field
"Reason" (free text, at most 200 characters) and the button **Start**. The review records who
requested it and why. While a requested review is still running, the button is refused with the
message "A requested portfolio review is still running."

### 9.3 Steps

| Step                    | Kind                   | What happens                                                                     |
|-------------------------|------------------------|----------------------------------------------------------------------------------|
| Select loans for review | automatic              | Picks the loans, see the rule below.                                             |
| Any loans to review?    | decision               | `no` when the selection is empty.                                                |
| Nothing to review       | end                    | Status `Nothing to review`.                                                      |
| Review loan             | section, once per loan | Runs for every selected loan, all at the same time.                              |
| Request credit check    | automatic              | Asks the module `loan-approval` for a credit check of the customer. See 10.      |
| Credit check finished   | message                | The new score for this loan arrives.                                             |
| Loan at risk?           | decision               | See the rule below.                                                              |
| Assess loan at risk     | task                   | A risk analyst decides what to do. See 11.3.                                     |
| Record review result    | automatic              | Writes the review date, the new score and the watch list flag into the register. |
| Loan reviewed           | end of the section     |                                                                                  |
| Send review report      | automatic              | Mail `PORTFOLIO_REVIEW_REPORT` to the mailbox `RISK_MANAGERS`.                   |
| Portfolio reviewed      | end                    | Status `Finished`.                                                               |

**Which loans.** A scheduled review takes every loan in the register whose last review (or payout,
if it was never reviewed) is 12 months ago or more, and every loan on the watch list whose last
review is 1 month ago or more. A requested review takes every loan in the register. A loan that is
part of another running review is skipped.

**Loan at risk.** `yes` when the new score is below 500, or 100 points or more below the last known
score. Otherwise `no`.

**Review report.** Number of reviewed loans, loans at risk, loans put on the watch list, loans
taken off the watch list, and the list of loans at risk with old and new score.

Statuses: `Running`, `Finished`, `Nothing to review`.

The case page of a portfolio review shows: number, kind (`Scheduled` or `Requested`), requested by
and reason (for a requested review), start and end, and one row per loan with loan account number,
customer, old score, new score, at risk yes or no, decision and who decided.

## 10. How the two modules work together

The two modules know nothing about each other's inside. They agree on two business messages and
nothing more:

| Message                                        | From                                             | To                 | Content                                                                                                      |
|------------------------------------------------|--------------------------------------------------|--------------------|--------------------------------------------------------------------------------------------------------------|
| Credit check requested / Credit check finished | `loan-maintenance` asks, `loan-approval` answers |                    | who asked (`PORTFOLIO_REVIEW`), case number, loan account number, customer number; the answer adds the score |
| Loan paid out                                  | `loan-approval`                                  | `loan-maintenance` | loan account number, loan request number, customer number and name, amount, term, payout date, score         |

The credit check works the same for the portfolio review as for loans and overdrafts. It does not
change when a new process starts to use it.

## 11. Working in the Business Cockpit

### 11.1 What the cockpit already does

The cockpit lists tasks and cases, lets people claim a task, assign it, set a follow-up date and
write notes, and sends notifications by mail. This service does not build any of that. It tells
the cockpit, for each task and case, the details below, and it brings the parts that only it can
know: forms, case pages, columns and buttons.

### 11.2 Tasks

| Task                   | Case             | Who may work on it                                                | Assigned to              | Due                          | Notification by the cockpit      |
|------------------------|------------------|-------------------------------------------------------------------|--------------------------|------------------------------|----------------------------------|
| Call customer          | Loan request     | `ADVISORS`                                                        | the advisor of the case  | 1 day after the request      | as each user set it              |
| Check document         | Loan request     | `BACK_OFFICE`                                                     | nobody, first who claims | 2 days after the task opened | as each user set it              |
| Assess risk            | Loan request     | `RISK_TEAM`                                                       | nobody                   | 2 days after the task opened | none (see below)                 |
| Approve loan           | Loan request     | `APPROVERS`, not the risk analyst of this loan, not the requester | nobody                   | the promised answer date     | always, users cannot turn it off |
| Check contract         | Loan request     | `BACK_OFFICE`                                                     | nobody                   | 2 days after the task opened | as each user set it              |
| Rate customer manually | Credit check     | `RISK_TEAM`                                                       | nobody                   | 1 day after the task opened  | always                           |
| Assess loan at risk    | Portfolio review | `RISK_TEAM`                                                       | nobody                   | 5 days after the task opened | as each user set it              |

For "Assess risk" the cockpit sends no notification. The risk team works from its shared mailbox,
and the service writes one mail `RISK_TEAM_NEW_ASSESSMENT` to the mailbox `RISK_TEAM` when the task
opens. Two messages about one task teach people to ignore both.

"Call customer" is assigned to the advisor of the case, but any member of `ADVISORS` may take it
over, for example while the advisor is ill.

**Task titles.** The title says what to do and for whom, so nobody has to open a task to see it:

| Task                   | English                                           | German                                                          |
|------------------------|---------------------------------------------------|-----------------------------------------------------------------|
| Call customer          | Call Jane Roe about 25,000.00 EUR                 | Jane Roe wegen 25.000,00 EUR anrufen                            |
| Call customer, again   | Call Jane Roe again, attempt 2                    | Jane Roe erneut anrufen, Versuch 2                              |
| Check document         | Check the proof of income of Jane Roe             | Einkommensnachweis von Jane Roe prüfen                          |
| Assess risk            | Assess the risk of 25,000.00 EUR for Jane Roe     | Risiko von 25.000,00 EUR für Jane Roe bewerten                  |
| Approve loan           | Approve 25,000.00 EUR for Jane Roe by 24 Nov 2026 | 25.000,00 EUR für Jane Roe bis 24.11.2026 genehmigen            |
| Check contract         | Check the signed contract of Jane Roe             | Unterschriebenen Vertrag von Jane Roe prüfen                    |
| Rate customer manually | Rate Jane Roe manually, the agency did not answer | Jane Roe manuell bewerten, die Auskunftei hat nicht geantwortet |
| Assess loan at risk    | Score of Jane Roe fell from 820 to 480            | Score von Jane Roe von 820 auf 480 gefallen                     |

**Case titles:** "Loan request LR-2026-000123, Jane Roe, 25,000.00 EUR", "Overdraft request
OD-2026-000042, Jane Roe, 1,500.00 EUR", "Credit check CC-2026-004711, Jane Roe", "Portfolio
review PR-2026-000007, scheduled" (German: "Kreditantrag", "Überziehungsrahmen", "Bonitätsprüfung",
"Portfolioprüfung, geplant" or "angefordert"). The overdraft case is called "Überziehungsrahmen" in
every German text, also where a credit check names the case that asked for it.

**Columns of the task list.**

| Task                   | Columns                                                                   |
|------------------------|---------------------------------------------------------------------------|
| loan request tasks     | customer, amount, risk class (once known), advisor, promised answer date  |
| Rate customer manually | customer, asked for (loan request, overdraft request or portfolio review) |
| Assess loan at risk    | customer, loan account number, old score, new score                       |

**Search.** The search box of the task list and of the case list finds a task or case by customer
name, customer number, customer phone number, or case number. The phone number is not a column, but
a customer who calls the bank gives it, so it must be found. It finds the tasks and cases of loan
requests and overdraft requests. Credit checks and portfolio reviews do not hold the phone number,
because personal data goes only where it is needed (section 4).

**People who worked on a task may read it later.** Somebody who opened a task to work on it may
still open and read it after it is done, even after they left the group. They can no longer change
it.

**Drafts.** Every form has **Save**. A saved draft stays with the task, and whoever opens the task
next sees it. Nothing else sees a draft: not the case page, not other tasks, not a decision of the
process. Only **Complete** makes the result count.

### 11.3 Forms

Every form shows the case data a person needs at the top, read only, and the fields below. A form
that a person may only read shows everything read only and no buttons.

**Call customer**

Shows: customer name, phone, preferred language, amount, term, purpose, promised answer date,
number of earlier attempts.

| Button             | Rule                                                                                                                                                                                                                                                                                                                                                |
|--------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Customer confirmed | needs the checkbox "Customer agrees to the credit check". Completes the task.                                                                                                                                                                                                                                                                       |
| Not reached        | the task stays open, the attempt is counted, and the task gets a follow-up date: the next working day at 09:00. The cockpit hides it from the open tasks until then. The title changes to "Call ... again, attempt N". After the third attempt that did not reach the customer, the service sends the letter `PLEASE_CALL_US`. The task stays open. |
| Customer withdraws | needs a reason. Withdraws the loan request as in 5.6.                                                                                                                                                                                                                                                                                               |

**Check document**

Shows: customer, document type, archive reference, amount.

| Field / button | Rule                                                                                  |
|----------------|---------------------------------------------------------------------------------------|
| Decision       | `Accept` or `Reject`, required                                                        |
| Reason         | required for `Reject`: `Unreadable`, `Expired`, `Wrong person`, `Incomplete`, `Other` |
| Note           | required for `Other`, at most 500 characters                                          |
| Complete       |                                                                                       |

**Assess risk**

Shows: customer, amount, term, purpose, score, risk class, documents with their check results.

| Field / button | Rule                                                              |
|----------------|-------------------------------------------------------------------|
| Recommendation | `Approve` or `Reject`, required                                   |
| Collateral     | required for risk class `HIGH`, free text, at most 500 characters |
| Comment        | required, at most 1,000 characters                                |
| Complete       |                                                                   |

**Approve loan**

Shows: everything of "Assess risk", plus the risk assessment (read only) and who did it.

| Field / button | Rule                                                                    |
|----------------|-------------------------------------------------------------------------|
| Decision       | `Approve` or `Reject`, required                                         |
| Reason         | optional for `Approve`, required for `Reject`, at most 1,000 characters |
| Complete       |                                                                         |

**Check contract**

Shows: customer, amount, term, interest rate, monthly instalment, partner bank (if any), signing
date.

| Field / button                          | Rule     |
|-----------------------------------------|----------|
| Signature matches the identity document | required |
| All pages are signed                    | required |
| Complete                                |          |

**Rate customer manually**

Shows: customer, who asked and for which case, when the agency was asked.

| Field / button | Rule                                                               |
|----------------|--------------------------------------------------------------------|
| Score          | required, whole number 0 to 1000                                   |
| Source         | required, free text, for example "second agency, report of 19 Nov" |
| Complete       |                                                                    |

**Assess loan at risk**

Shows: customer, loan account number, amount, payout date, old score, new score, on the watch list
or not, the history of earlier reviews of this loan.

| Field / button | Rule                                                                                |
|----------------|-------------------------------------------------------------------------------------|
| Decision       | `No action`, `Put on watch list`, `Take off watch list` (only when on it), required |
| Comment        | required unless `No action`, at most 1,000 characters                               |
| Complete       |                                                                                     |

### 11.4 Four eyes

The person who assessed the risk of a loan must not approve it. Neither may the person who
requested it. The cockpit does not offer "Approve loan" to them. If they open it anyway, for
example with a link, the form is read only, and an attempt to complete it is refused.

### 11.5 Case pages

Each case has a page with three parts: the details of the case, the open tasks of the case, and the
actions on the whole case.

**Loan request page.**

- Details: number, customer (name, number, phone), advisor, amount, term, purpose, status,
  promised answer date, score and risk class (once known), documents and their check results, risk
  assessment and approval (once done), partner bank answers, interest rate and monthly instalment
  (once known), signing date, end of the withdrawal period, loan account number (once paid out).
- Open tasks of the case, from the cockpit.
- **Process**: the process model with the step where the case stands now, and the list of steps
  the case went through, with start and end time.
- **Changes**: every change of the case, with who caused it and when.
- Actions:

| Action                     | Who                       | When                           | What happens                                                                                                                               |
|----------------------------|---------------------------|--------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------|
| Withdraw loan request      | `ADVISORS`, `TEAM_LEADS`  | open and not paid out          | asks for a reason, then 5.6                                                                                                                |
| Change advisor             | `TEAM_LEADS`              | open                           | choose a member of `ADVISORS`. The case gets the new advisor. If "Call customer" is open, it moves to the new advisor ("Advisor changed"). |
| Register missing documents | `ADVISORS`, `BACK_OFFICE` | status `Waiting for documents` | add rows of document type and archive reference, then "Missing documents received"                                                         |

An action that is not allowed for the user is not shown. An action that is no longer possible
(for example because the case moved on meanwhile) is refused with a message that says why, and the
page loads the case again.

**Overdraft request page.** Number, customer, current account, requested limit, score, granted
limit, status. No actions.

**Credit check page.** See 7. No actions.

**Portfolio review page.** See 9.3. No actions.

**Case list columns.**

| Case              | Columns                                          |
|-------------------|--------------------------------------------------|
| Loan request      | customer, amount, status, advisor                |
| Overdraft request | customer, requested limit, granted limit, status |
| Credit check      | customer, asked for, status, score               |
| Portfolio review  | kind, number of loans, loans at risk, status     |

### 11.6 Buttons in the cockpit header

| Button                 | Who             | Opens                                 |
|------------------------|-----------------|---------------------------------------|
| Request a loan         | `ADVISORS`      | form "Request a loan" (5.1)           |
| Request an overdraft   | `ADVISORS`      | form "Request an overdraft" (8)       |
| Start portfolio review | `RISK_MANAGERS` | dialog "Start portfolio review" (9.2) |

A user who is in none of these groups sees none of these buttons.

## 12. Surrounding systems

The API of each system is in the folder `openapi/` of this package.

| System                 | File                  | Called by the service for                                    | Calls the service back with                  |
|------------------------|-----------------------|--------------------------------------------------------------|----------------------------------------------|
| Core banking           | `core-banking.yaml`   | customer data, paying out a loan, setting an overdraft limit | nothing                                      |
| Credit agency          | `credit-agency.yaml`  | "Ask credit agency"                                          | "Agency answer received"                     |
| Partner bank (each)    | `partner-bank.yaml`   | "Request partner offer", "Remind partner bank"               | "Wait for partner answer" (offer or refusal) |
| E-signature service    | `e-signature.yaml`    | "Send contract for signing", voiding an envelope             | "Contract signed", "Contract declined"       |
| Correspondence service | `correspondence.yaml` | every letter and mail in this document                       | nothing                                      |
| Treasury               | `treasury.yaml`       | nothing                                                      | "Interest rates published"                   |

The contract document itself (the PDF) is made by the service from the loan data. Its layout is not
part of this document; a simple one-page PDF with the loan data is enough.

## 13. Simulated systems, test data and demo scenarios

### 13.1 Simulated systems

For development, tests and demos, every surrounding system must be replaceable by a simulated one
that behaves like the real system: same API, answers later where the real one answers later. The
service itself works the same way with the real and with the simulated systems. A simulated system
picks its behaviour from the data it gets, as listed below.

All durations of this document (2 days, 3 days, 14 days, withdrawal period, payout run, monthly
start) must be configurable, so a demo or a test can run them in seconds.

### 13.2 Test customers

| Customer number | Name           | Score from the agency | Signs the contract?     |
|-----------------|----------------|-----------------------|-------------------------|
| `C-100001`      | Jane Roe       | 820, at once          | signs at once           |
| `C-100002`      | John Signing   | 680, at once          | signs at once           |
| `C-100003`      | Jack Nosign    | 700, at once          | declines                |
| `C-100004`      | Jim Avoidance  | 650, at once          | never answers           |
| `C-100005`      | Paula Slow     | never answers         | signs at once           |
| `C-100006`      | Rita Low       | 350, at once          | (never gets a contract) |
| `C-100007`      | Mark Medium    | 520, at once          | signs at once           |
| `C-100008`      | Nora Nopartner | 790, at once          | signs at once           |

Every test customer has one current account, `alice` as advisor (except `C-100007`, who has
`erin`), a phone number and an e-mail address. The simulated credit agency picks the score from
the customer number and the purpose of the inquiry (7). For the purpose `PORTFOLIO_MONITORING` it
returns 480 for `C-100001` and the same score as in the table for everybody else.

### 13.3 Partner banks in simulation

| Partner bank | Behaviour                                                |
|--------------|----------------------------------------------------------|
| `PB-NORTH`   | offers a funding margin of 1.10 % at once                |
| `PB-SOUTH`   | answers only after the reminder, with a margin of 0.95 % |
| `PB-EAST`    | refuses at once                                          |

Every partner bank refuses a request with the score 790. This is the score of `C-100008` (13.2),
and no other test customer has it. A partner bank gets no customer number, so the score is the
only way the simulation can tell her apart.

### 13.4 Demo scenarios

A tester or a product owner must be able to bring a new, real loan request to each of these points
with one action, without clicking through the steps before. The case gets there through the real
steps, with the simulated systems answering:

| Scenario                      | Where the case stands                              |
|-------------------------------|----------------------------------------------------|
| Call customer open            | "Call customer" open                               |
| Documents being checked       | "Check document" tasks open                        |
| Waiting for missing documents | after "Request missing documents"                  |
| Manual rating open            | "Rate customer manually" open in the credit check  |
| Risk assessment open          | "Assess risk" open, risk class `HIGH`              |
| Approval open                 | "Approve loan" open                                |
| Waiting for partner banks     | in "Get partner offer"                             |
| Waiting for interest rates    | waiting for "Interest rates published"             |
| Check contract open           | "Check contract" open                              |
| Withdrawal period             | after "Send contract copy"                         |
| Loan at risk                  | a portfolio review with "Assess loan at risk" open |

## 14. Volumes

About 200 loan requests and 50 overdraft requests per working day. About 5,000 loans in the
register. A scheduled portfolio review takes up to 600 loans. Up to 300 people work in the cockpit
at the same time.

## 15. Acceptance criteria

Each criterion must be covered by an automated test that runs the real service with simulated
systems.

### Loan request: start and call

- **AC-01** Given `alice` is logged in, when she requests a loan of 25,000.00 EUR over 60 months for
  `C-100001`, then a case `LR-...` with status `Requested` is in the case list, and a task "Call
  customer" assigned to `alice` with the title "Call Jane Roe about 25,000.00 EUR" is due 1 day
  later.
- **AC-02** Given the form "Request a loan", when the amount is 999.99 or 250,000.01, or the term is
  11 or 121, or the customer number is unknown, then no case is created and the form says what is
  wrong.
- **AC-03** Given `alice` requested the loan herself, then the cockpit does not notify her about
  "Call customer".
- **AC-04** Given "Call customer" is open, when `alice` presses "Not reached", then the task stays
  open with a follow-up date of the next working day at 09:00, and its title is "Call Jane Roe
  again, attempt 2".
- **AC-05** Given three attempts did not reach the customer, then the letter `PLEASE_CALL_US` is sent
  once, and the task is still open.
- **AC-06** Given "Call customer" is open for `alice`, when `lea` changes the advisor to `erin`, then
  the old task is closed, a new "Call customer" is assigned to `erin`, and `lea` is recorded as the
  person who caused it.
- **AC-07** Given `john` is logged in, then he sees no button "Request a loan", and the module's
  start form is not even loaded for him.

### Documents

- **AC-08** Given a loan of 25,000.00 EUR with an identity document, a proof of income and bank
  statements, when the call is confirmed, then three "Check document" tasks are open at the same
  time.
- **AC-09** Given one document is rejected, when all checks are done, then the letter
  `MISSING_DOCUMENTS_REQUESTED` names that document, and the status is `Waiting for documents`.
- **AC-10** Given the status `Waiting for documents`, when `frank` registers a new proof of income,
  then only the new document gets a "Check document" task.
- **AC-11** Given the status `Waiting for documents`, when 14 days pass, then the letter
  `LOAN_REQUEST_CLOSED_INCOMPLETE` is sent and the case ends with status `Incomplete`.
- **AC-12** Given a loan of 25,000.00 EUR without bank statements, when all handed-in documents are
  accepted, then the documents are still missing.

### Credit check and risk

- **AC-13** Given complete documents, then a credit check case `CC-...` is created that names the
  loan request, and the loan request waits with status `Credit check`.
- **AC-14** Given customer `C-100005`, when 2 days pass without an agency answer, then "Rate customer
  manually" opens for `RISK_TEAM`, and the score entered by `bob` reaches the loan request.
- **AC-15** Given the agency sends the same answer twice, then the loan request goes on once.
- **AC-16** Given the decision table, then every cell of 5.3 gives the risk class it shows (one test
  per cell, at both edges of each range).
- **AC-17** Given customer `C-100006` (score 350), then the letter `LOAN_REJECTED` with reason
  `CREDIT_SCORE_TOO_LOW` is sent and the case ends with status `Rejected`, without a risk assessment.
- **AC-18** Given a risk class `LOW`, then there is no "Assess risk" and no "Approve loan".
- **AC-19** Given risk class `HIGH`, when the risk analyst completes "Assess risk" without collateral,
  then it is refused.
- **AC-20** Given "Assess risk" opens, then the mail `RISK_TEAM_NEW_ASSESSMENT` goes to the mailbox
  `RISK_TEAM`, and the cockpit sends no notification for this task.
- **AC-21** Given a loan of 150,000.00 EUR in "Assess risk", then the mail
  `HEAD_OF_LENDING_VERY_LARGE_LOAN` is sent while "Assess risk" is still open.

### Approval and four eyes

- **AC-22** Given `carol` assessed the risk, then "Approve loan" is not offered to her, and her
  attempt to complete it is refused. `dave` can approve it.
- **AC-23** Given "Approve loan" opens, then its due date is the promised answer date, and every
  approver is notified, whatever their own settings say.
- **AC-24** Given the approver rejects, then the letter `LOAN_REJECTED` with reason `NOT_APPROVED`
  is sent and the case ends with status `Rejected`.

### Partner banks

- **AC-25** Given an approved loan of 150,000.00 EUR, then all three partner banks are asked for a
  share of 75,000.00 EUR at the same time.
- **AC-26** Given the simulated partner banks of 13.3, then `PB-SOUTH` gets one reminder after 2 days,
  `PB-SOUTH` is chosen with 0.95 %, and the case page shows the refusal of `PB-EAST`.
- **AC-27** Given a partner bank has not answered after 3 days, then its answer is recorded as
  missing, and a later answer is refused.
- **AC-28** Given customer `C-100008` with 150,000.00 EUR, then the letter `LOAN_REJECTED` with reason
  `NO_PARTNER_BANK` is sent and the case ends with status `Rejected`.
- **AC-29** Given a loan below 100,000.00 EUR, then no partner bank is asked.

### Offer, contract and payout

- **AC-30** Given two loan requests wait for interest rates, when treasury publishes, then both go
  on and use the rates of that publication. A loan request that arrives after the publication waits
  for the next one.
- **AC-31** Given 25,000.00 EUR, 60 months, risk class `MEDIUM` and a rate of 5.40 %, then the
  monthly instalment is 476.38 EUR.
- **AC-32** Given customer `C-100003` with a loan of 8,000.00 EUR, then the case ends with status
  `Customer declined`.
- **AC-33** Given customer `C-100004` with a loan of 8,000.00 EUR, when 14 days pass after sending
  the contract, then the envelope is voided, the letter `OFFER_EXPIRED` is sent and the case ends
  with status `Offer expired`.
- **AC-34** Given a signed contract with a chosen partner bank, then two contract copies are sent,
  one after the other: to the customer, then to the partner bank.
- **AC-35** Given a loan of 9,999.99 EUR signed on a day D, then the loan waits for the payout run
  after D + 14 days. For 10,000.00 EUR it waits until after D + 28 days.
- **AC-36** Given the withdrawal period is over, when the next payout run comes, then core banking
  pays the loan out once, the loan is in the register of `loan-maintenance`, and the case ends with
  status `Paid out`.

### Withdrawal and ended cases

- **AC-37** Given any open, not paid-out loan request, when `alice` withdraws it with a reason, then
  open tasks are closed, an open envelope is voided, the letter `WITHDRAWAL_CONFIRMED` is sent, and
  the case ends with status `Withdrawn`.
- **AC-38** Given a paid-out loan request, then the action "Withdraw loan request" is not shown, and
  a direct attempt is refused.
- **AC-39** Given any case has ended, then its case page shows the end time and the final status.

### Overdraft

- **AC-40** Given `C-100002` (score 680) requests 1,500 EUR, then the limit is set to 700 EUR in core
  banking, and the letter `OVERDRAFT_CONFIRMED` is sent.
- **AC-41** Given `C-100007` (score 520) requests 600 EUR, then the overdraft is rejected and the
  letter `OVERDRAFT_REJECTED` is sent.

### Portfolio review

- **AC-42** Given three loans in the register, one reviewed 13 months ago, one reviewed 2 months ago
  and on the watch list, one reviewed 2 weeks ago, when the scheduled review starts, then it takes
  the first two loans.
- **AC-43** Given `grace` presses "Start portfolio review" with a reason, then a requested review of
  all loans in the register starts, and it records `grace` and the reason. A second press while it
  runs is refused.
- **AC-44** Given a loan of `C-100001` with last score 820 in a review, then the new score 480 opens
  "Assess loan at risk" with the title "Score of Jane Roe fell from 820 to 480".
- **AC-45** Given the review of every loan is done, then the mail `PORTFOLIO_REVIEW_REPORT` with the
  counts of 9.3 goes to the mailbox `RISK_MANAGERS`, and the review ends with status `Finished`.
- **AC-46** Given the register is empty, then a review ends at once with status `Nothing to review`.

### Cockpit

- **AC-47** Given `bob` completed "Assess risk" and then left `RISK_TEAM`, then he can still open the
  task and read it, but not change it.
- **AC-48** Given a draft of "Assess risk" is saved, then the case page and "Approve loan" do not show
  it.
- **AC-49** Given a search for the phone number of `C-100001`, then the task list finds the open
  tasks of Jane Roe's loan request.
- **AC-50** Given a user who switched to German, then task titles, case titles, forms and case pages
  are in German, as in 11.2.
- **AC-51** Given each demo scenario of 13.4, when it is started, then a new case stands at the named
  point within one minute.
- **AC-52** Given any change of a loan request, then the "Changes" part of the case page shows it with
  who and when.

## 16. Glossary

| Term                 | Meaning                                                                                             |
|----------------------|-----------------------------------------------------------------------------------------------------|
| Advisor              | The bank employee who looks after a customer. Core banking names the advisor of each customer.      |
| Approver             | A person in `APPROVERS` who decides on a loan with risk class `MEDIUM` or `HIGH`.                   |
| Business Cockpit     | The bank's existing user interface where people find their tasks and cases.                         |
| Case                 | One loan request, overdraft request, credit check or portfolio review, from start to end.           |
| Case page            | The page of one case in the cockpit.                                                                |
| Credit agency        | An external company that knows the credit history of people and gives a score.                      |
| Credit score, score  | A number from 0 to 1000 that says how likely a customer pays back. Higher is better.                |
| Follow-up date       | A date until which a task is hidden from the list of open tasks.                                    |
| Funding margin       | What a partner bank asks for its share, in percent per year. Lower is better for the bank.          |
| Large loan           | A loan of 10,000.00 EUR or more.                                                                    |
| Very large loan      | A loan of 100,000.00 EUR or more.                                                                   |
| Loan register        | The list of paid-out loans that the module `loan-maintenance` keeps.                                |
| Partner bank         | Another bank that takes half of a very large loan.                                                  |
| Payout run           | The moment every working day at 16:00 when core banking pays out loans.                             |
| Promised answer date | 5 days after the loan request. The bank promised the customer a decision by then.                   |
| Risk class           | `LOW`, `MEDIUM`, `HIGH` or `REJECT`, from score and amount (5.3).                                   |
| Task                 | Work for a person, shown in the cockpit's task list.                                                |
| Watch list           | Loans the risk team wants to review every month instead of every year.                              |
| Withdrawal period    | The time after signing in which the customer can still withdraw: 14 days, 28 days for a large loan. |

## 17. Appendix: what this story leaves out, and why

This story collects many situations into one bank. Some ideas did not fit, or did not have a
business meaning of their own:

| Left out                                                                                                                                                                                                | Why                                                                                                                 |
|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| Extra checks that a case worker picks freely for each loan                                                                                                                                              | Running such a freely chosen set of steps works only with some process engines. The service must not depend on one. |
| Asking partner banks once per region and, inside, once per partner bank                                                                                                                                 | Regions add nothing to this bank. One round per partner bank shows the same.                                        |
| A separate process that only watches for the interest rate publication                                                                                                                                  | It has no business meaning. The loan request already waits for the publication.                                     |
| A credit rating asked while the advisor waits, before the case starts                                                                                                                                   | It would be a second way to get a score. The credit check with the agency is the one way.                           |
| A loan request started by a message from another channel                                                                                                                                                | Loan requests start only in the cockpit here. The portfolio review shows a start by request.                        |
| A portfolio review started by a broadcast that nobody addresses                                                                                                                                         | A review on request comes from one person with a reason, so it is addressed to the review.                          |
| A check of a "withdrawn" flag after the withdrawal period                                                                                                                                               | The withdrawal is handled once, at any time until payout, by "Withdraw loan request".                               |
| One signature per signer, or several borrowers                                                                                                                                                          | One borrower per loan keeps the contract simple.                                                                    |
| Opening "Call customer" in a customer relationship system                                                                                                                                               | The bank has no such system in this story. The form shows the phone number.                                         |
| Document checks that run at the same time as the risk assessment                                                                                                                                        | Here the documents are checked before the credit check, so the risk assessment always sees them.                    |
| A risk assessment done by hand in an old version of the process and automatically in a new one                                                                                                          | Kept only as the general rule that running cases keep the rules they started with (section 4).                      |
| Moving running cases to another process engine, the cost of an idle service, load measurement, packaging of modules and user interfaces, storage variants, decoupling of the model from the stored data | These are technical choices with no business meaning. The developer decides them.                                   |
| A page for master data, for example to switch partner banks on and off                                                                                                                                  | Not needed for the story. Partner banks are switched in the configuration.                                          |
