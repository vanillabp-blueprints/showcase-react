// The client of the module API. @hey-api/openapi-ts writes it from the OpenAPI file of the module
// into src/generated/loan-maintenance, see `npm run generate:client` and openapi-ts.config.mjs. A
// changed API breaks this build and not the running dialog. Its names come from the OpenAPI file,
// as they do on the Java side: the tag `loan-maintenance` becomes the class LoanMaintenanceApi, each
// operation one of its methods, and each schema a type of the same name.
//
// Every call goes below /wm. The cockpit serves each module below /wm/<module id>/ and forwards
// the path to the workflow module, and the dev server of the dev shell does the same. So the
// browser talks to one origin only.

import { client, LoanMaintenanceApi } from '@loan-maintenance-client';

export type {
  AssessLoanAtRiskForm,
  AssessLoanAtRiskInput,
  EarlierReview,
  LoanDecision,
  LocalizedText,
  PortfolioReviewCase,
  PortfolioReviewLoan,
  Problem,
  StartedPortfolioReview,
  StartPortfolioReviewInput,
} from '@loan-maintenance-client';

/**
 * An answer which is not a success. The generated client throws only the body of such an answer,
 * without its status. So without this class the dialog could not tell "a requested review runs"
 * (409) from "the reason is wrong" (400) or from a module which does not answer.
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

/** The API of the workflow module loan-maintenance. */
export const loanMaintenance = new LoanMaintenanceApi();
