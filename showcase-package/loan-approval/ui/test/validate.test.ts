import { describe, expect, it } from 'vitest';
import { problemsOf, type FormValues } from '../src/start-form/validate';

const correct = (): FormValues => ({
  customerNumber: 'C-100001',
  amount: '25000',
  termMonths: '60',
  purpose: 'A new kitchen',
  documents: [{ documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-1' }],
});

describe('what the form of a loan request accepts', () => {
  it('accepts a correct request', () => {
    expect(problemsOf(correct())).toEqual({});
  });

  it.each([
    ['1000', undefined],
    ['1000.00', undefined],
    ['250000', undefined],
    ['999.99', 'OUT_OF_RANGE'],
    ['250000.01', 'OUT_OF_RANGE'],
    ['12,5', 'OUT_OF_RANGE'],
    ['abc', 'OUT_OF_RANGE'],
    ['', 'MISSING'],
  ])('an amount of "%s" is %s', (amount, code) => {
    expect(problemsOf({ ...correct(), amount }).amount).toBe(code);
  });

  it.each([
    ['12', undefined],
    ['120', undefined],
    ['11', 'OUT_OF_RANGE'],
    ['121', 'OUT_OF_RANGE'],
    ['60.5', 'OUT_OF_RANGE'],
    ['', 'MISSING'],
  ])('a term of "%s" is %s', (termMonths, code) => {
    expect(problemsOf({ ...correct(), termMonths }).termMonths).toBe(code);
  });

  it.each([
    ['C-100001', undefined],
    ['C-10000', 'WRONG_FORMAT'],
    ['100001', 'WRONG_FORMAT'],
    ['C-1000012', 'WRONG_FORMAT'],
    ['', 'MISSING'],
  ])('a customer number of "%s" is %s', (customerNumber, code) => {
    expect(problemsOf({ ...correct(), customerNumber }).customerNumber).toBe(code);
  });

  it('wants a purpose of at most 200 characters', () => {
    expect(problemsOf({ ...correct(), purpose: 'x'.repeat(200) }).purpose).toBeUndefined();
    expect(problemsOf({ ...correct(), purpose: 'x'.repeat(201) }).purpose).toBe('TOO_LONG');
    expect(problemsOf({ ...correct(), purpose: '  ' }).purpose).toBe('MISSING');
  });

  it('wants at least one document, and every row complete', () => {
    expect(problemsOf({ ...correct(), documents: [] }).documents).toBe('MISSING');
    expect(problemsOf({ ...correct(), documents: [{ documentType: '', archiveReference: 'ARC-1' }] }).documents).toBe('INCOMPLETE');
    expect(problemsOf({ ...correct(), documents: [{ documentType: 'BANK_STATEMENTS', archiveReference: ' ' }] }).documents).toBe('INCOMPLETE');
  });
});
