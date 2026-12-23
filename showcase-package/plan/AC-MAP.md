# Acceptance criteria and their tests

Every criterion AC-01 to AC-52 of requirement section 15 has an automated test whose name or display name contains the id. `sh plan/checks/ac-coverage.sh` fails if one has none; `sh plan/checks/ac-coverage.sh list` prints this table again.

| Criterion | Test classes or files |
|-----------|-----------------------|
| AC-01 | CallCustomerIT.java, RequestLoanIT.java |
| AC-02 | RequestLoanIT.java |
| AC-03 | CallCustomerIT.java |
| AC-04 | CallAgainRulesTest.java, NotReachedIT.java |
| AC-05 | NotReachedIT.java |
| AC-06 | ChangeAdvisorIT.java |
| AC-07 | UserInterfaceIT.java, RequestLoanIT.java |
| AC-08 | CheckDocumentsIT.java, DocumentCheckTest.java |
| AC-09 | MissingDocumentsIT.java, MissingDocumentsTest.java |
| AC-10 | MissingDocumentsIT.java, MissingDocumentsTest.java |
| AC-11 | MissingDocumentsIT.java, MissingDocumentsTest.java |
| AC-12 | CheckDocumentsIT.java, DocumentCheckTest.java |
| AC-13 | CreditCheckIT.java, AgencyScoresTest.java |
| AC-14 | ManualRatingIT.java |
| AC-15 | CreditCheckIT.java |
| AC-16 | RiskClassIT.java |
| AC-17 | EndToEndIT.java, RejectLowScoreIT.java |
| AC-18 | RiskClassIT.java |
| AC-19 | AssessRiskIT.java |
| AC-20 | AssessRiskIT.java |
| AC-21 | VeryLargeLoanIT.java |
| AC-22 | ApprovalIT.java, FourEyesRulesTest.java |
| AC-23 | ApprovalIT.java |
| AC-24 | ApprovalIT.java |
| AC-25 | PartnerOffersIT.java |
| AC-26 | PartnerReminderIT.java |
| AC-27 | PartnerReminderIT.java |
| AC-28 | PartnerOffersIT.java |
| AC-29 | PartnerOffersIT.java |
| AC-30 | InterestRatesIT.java, InterestRatePublicationTest.java |
| AC-31 | AnnuityTest.java, InterestRatePublicationTest.java |
| AC-32 | OfferEndsIT.java |
| AC-33 | OfferEndsIT.java |
| AC-34 | ContractCopiesIT.java |
| AC-35 | ContractSignedIT.java, PayoutIT.java, PayoutScheduleTest.java |
| AC-36 | EndToEndIT.java, PayoutIT.java, PayoutScheduleTest.java, LoanRegisterIT.java |
| AC-37 | EndToEndIT.java, WithdrawalIT.java |
| AC-38 | WithdrawalIT.java |
| AC-39 | LoanCasePageIT.java, OtherCasePagesIT.java, OtherCasePagesIT.java |
| AC-40 | OverdraftIT.java, OverdraftLimitRulesTest.java |
| AC-41 | OverdraftIT.java, OverdraftLimitRulesTest.java |
| AC-42 | PortfolioStartIT.java, LoanSelectionRulesTest.java |
| AC-43 | data-entries.test.ts, validate.test.ts, PortfolioStartIT.java, LoanSelectionRulesTest.java |
| AC-44 | EndToEndIT.java, LoanReviewIT.java, AssessLoanAtRiskIT.java, AgencyScoresTest.java |
| AC-45 | EndToEndIT.java, LoanReviewIT.java, AssessLoanAtRiskIT.java |
| AC-46 | PortfolioStartIT.java |
| AC-47 | CockpitDetailsIT.java, CockpitDetailsIT.java |
| AC-48 | CockpitDetailsIT.java, CockpitDetailsIT.java |
| AC-49 | CockpitDetailsIT.java, CockpitDetailsIT.java |
| AC-50 | languages.test.ts, GermanTextsIT.java, CreditCheckGermanTitlesTest.java, languages.test.ts, GermanTextsIT.java |
| AC-51 | DemoScenariosIT.java |
| AC-52 | ChangesHistoryIT.java, ChangesHistoryIT.java |
