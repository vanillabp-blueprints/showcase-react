import { describe, expect, it } from 'vitest';
import { REASON_MAXIMUM, reasonProblemOf } from '../src/portfolio-review-start/validate';

describe('the reason of a portfolio review', () => {
  it('AC-43 is required, and a reason of blanks is none', () => {
    expect(reasonProblemOf('')).toBe('MISSING');
    expect(reasonProblemOf('   \n ')).toBe('MISSING');
  });

  it('AC-43 has at most 200 characters, counted without the blanks around it', () => {
    expect(reasonProblemOf('x'.repeat(REASON_MAXIMUM))).toBeUndefined();
    expect(reasonProblemOf(`  ${'x'.repeat(REASON_MAXIMUM)}  `)).toBeUndefined();
    expect(reasonProblemOf('x'.repeat(REASON_MAXIMUM + 1))).toBe('TOO_LONG');
  });

  it('AC-43 is accepted as free text', () => {
    expect(reasonProblemOf('The market for real estate changed')).toBeUndefined();
  });
});
