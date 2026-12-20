// What the bank accepts as the reason of a portfolio review, checked in the dialog before anything
// is sent. The module checks the same again, because only the module can be trusted. The name of
// the field and the codes are the ones of the module, so the dialog shows an answer of the module
// in the same way as a problem it found itself.

/** The longest reason, in characters. */
export const REASON_MAXIMUM = 200;

/**
 * Finds what is wrong with the reason. A reason of blanks is no reason.
 *
 * @param reason What the person typed.
 * @returns The code of the problem, or undefined if the review can start.
 */
export function reasonProblemOf(reason: string): 'MISSING' | 'TOO_LONG' | undefined {
  const trimmed = reason.trim();
  if (trimmed === '') return 'MISSING';
  if (trimmed.length > REASON_MAXIMUM) return 'TOO_LONG';
  return undefined;
}
