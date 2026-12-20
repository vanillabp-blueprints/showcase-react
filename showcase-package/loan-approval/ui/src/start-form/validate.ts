// What the bank accepts in a loan request, checked in the form before anything is sent. The
// module checks the same again, because only the module can be trusted. The names of the fields
// and the codes are the ones of the module, so the form shows an answer of the module in the same
// way as a problem it found itself.

import type { DocumentType } from '@gui-client';

/** The values as the person typed them. */
export interface FormValues {
  customerNumber: string;
  amount: string;
  termMonths: string;
  purpose: string;
  documents: { documentType: DocumentType | ''; archiveReference: string }[];
}

/** The wrong fields: the name of the field and what is wrong with it. */
export type Problems = Partial<Record<'customerNumber' | 'amount' | 'termMonths' | 'purpose' | 'documents', string>>;

export const SMALLEST_AMOUNT = 1000;
export const LARGEST_AMOUNT = 250000;
export const SHORTEST_TERM = 12;
export const LONGEST_TERM = 120;
export const LONGEST_PURPOSE = 200;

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
export function problemsOf(values: FormValues): Problems {
  const problems: Problems = {};

  if (values.customerNumber.trim() === '') problems.customerNumber = 'MISSING';
  else if (!CUSTOMER_NUMBER.test(values.customerNumber.trim())) problems.customerNumber = 'WRONG_FORMAT';

  const amount = numberOf(values.amount);
  if (values.amount.trim() === '') problems.amount = 'MISSING';
  else if (amount === undefined || amount < SMALLEST_AMOUNT || amount > LARGEST_AMOUNT) problems.amount = 'OUT_OF_RANGE';

  const term = numberOf(values.termMonths);
  if (values.termMonths.trim() === '') problems.termMonths = 'MISSING';
  else if (term === undefined || !Number.isInteger(term) || term < SHORTEST_TERM || term > LONGEST_TERM) problems.termMonths = 'OUT_OF_RANGE';

  if (values.purpose.trim() === '') problems.purpose = 'MISSING';
  else if (values.purpose.length > LONGEST_PURPOSE) problems.purpose = 'TOO_LONG';

  if (values.documents.length === 0) problems.documents = 'MISSING';
  else if (values.documents.some((row) => row.documentType === '' || row.archiveReference.trim() === '')) problems.documents = 'INCOMPLETE';

  return problems;
}

/** The amount as a number, for the request. Call it only for a form without problems. */
export const amountOf = (values: FormValues): number => Number(values.amount.trim());

/** The term as a number, for the request. Call it only for a form without problems. */
export const termOf = (values: FormValues): number => Number(values.termMonths.trim());
