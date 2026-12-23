// The client of the module API. @hey-api/openapi-ts writes it from the OpenAPI file of the module
// into src/generated/loan-approval, see `npm run generate:client` and openapi-ts.config.mjs. A
// changed API breaks this build and not the running form. Its names come from the OpenAPI file,
// as they do on the Java side: the tag `loan-approval` becomes the class LoanApprovalApi, each
// operation one of its methods, and each schema a type of the same name.
//
// Every call goes below /wm. The cockpit serves each module below /wm/<module id>/ and forwards
// the path to the workflow module, and the dev server of the dev shell does the same. So the
// browser talks to one origin only.

import { client, LoanApprovalApi } from '@loan-approval-client';

export type {
  ApprovalDecision,
  ApproveLoanForm,
  ApproveLoanInput,
  AssessRiskForm,
  AssessRiskInput,
  CallCustomerForm,
  CaseAction,
  CaseDocument,
  Change,
  ChangeAdvisorInput,
  ChangedValue,
  CallCustomerInput,
  CheckContractForm,
  CheckContractInput,
  CheckDocumentForm,
  CheckDocumentInput,
  CreditCheckCase,
  DocumentDecision,
  DocumentHandedIn,
  DocumentType,
  LoanRequest,
  LoanRequestCase,
  LocalizedText,
  OverdraftRequestCase,
  OverdraftRequestInput,
  PartnerAnswerRow,
  Problem,
  ProcessDefinition,
  ProcessElement,
  ProcessHistory,
  RateManuallyForm,
  RateManuallyInput,
  Recommendation,
  RejectionReason,
  RiskClass,
} from '@loan-approval-client';

/**
 * An answer which is not a success. The generated client throws only the body of such an answer,
 * without its status. So without this class the form could not tell "unknown customer" (404) from
 * "a value is wrong" (400) or from a module which does not answer.
 */
export class ResponseError extends Error {
  readonly response: Response;
  readonly body: unknown;

  constructor(response: Response, body: unknown) {
    super(`${response.status} ${response.statusText}`);
    this.name = 'ResponseError';
    this.response = response;
    this.body = body;
  }
}

client.setConfig({ baseUrl: '/wm' });
// Turns every answer which is not a success into a ResponseError. A network error has no answer
// and stays what fetch threw.
client.interceptors.error.use((error, response) => (response && !response.ok ? new ResponseError(response, error) : error));

/** The API of the workflow module loan-approval. */
export const loanApproval = new LoanApprovalApi();
