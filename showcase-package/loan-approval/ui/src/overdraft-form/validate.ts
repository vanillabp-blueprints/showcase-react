// What the bank accepts in an overdraft request, checked in the form before anything is sent. The
// module checks the same again, because only the module can be trusted. The names of the fields
// and the codes are the ones of the module, so the form shows an answer of the module in the same
// way as a problem it found itself.

/** The values as the person typed them. */
export interface OverdraftValues {
  customerNumber: string;
  currentAccount: string;
  requestedLimit: string;
}

/** The wrong fields: the name of the field and what is wrong with it. */
export type OverdraftProblems = Partial<Record<keyof OverdraftValues, string>>;

export const SMALLEST_LIMIT = 500;
export const LARGEST_LIMIT = 10000;
export const LIMIT_STEP = 100;

const CUSTOMER_NUMBER = /^C-[0-9]{6}$/;

/** A number written with digits and at most one point, or undefined. */
const numberOf = (text: string): number | undefined => {
  const trimmed = text.trim();
  return /^[0-9]+(\.[0-9]+)?$/.test(trimmed) ? Number(trimmed) : undefined;
};

/**
 * Finds what is wrong in the form.
 *
 * @param values What the person typed.
 * @returns One code per wrong field. Empty if the form can be sent.
 */
export function overdraftProblemsOf(values: OverdraftValues): OverdraftProblems {
  const problems: OverdraftProblems = {};

  if (values.customerNumber.trim() === '') problems.customerNumber = 'MISSING';
  else if (!CUSTOMER_NUMBER.test(values.customerNumber.trim())) problems.customerNumber = 'WRONG_FORMAT';

  if (values.currentAccount.trim() === '') problems.currentAccount = 'MISSING';

  const limit = numberOf(values.requestedLimit);
  if (values.requestedLimit.trim() === '') problems.requestedLimit = 'MISSING';
  else if (limit === undefined || limit < SMALLEST_LIMIT || limit > LARGEST_LIMIT) problems.requestedLimit = 'OUT_OF_RANGE';
  else if (limit % LIMIT_STEP !== 0) problems.requestedLimit = 'NOT_IN_STEPS';

  return problems;
}

/** The limit as a number, for the request. Call it only for a form without problems. */
export const limitOf = (values: OverdraftValues): number => Number(values.requestedLimit.trim());
