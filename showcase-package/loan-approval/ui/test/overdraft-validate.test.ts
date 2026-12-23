import { describe, expect, it } from 'vitest';
import { limitOf, overdraftProblemsOf, type OverdraftValues } from '../src/overdraft-form/validate';

const correct = (): OverdraftValues => ({
  customerNumber: 'C-100002',
  currentAccount: 'AT611904300234573202',
  requestedLimit: '1500',
});

describe('what the form of an overdraft request accepts', () => {
  it('accepts a correct request', () => {
    expect(overdraftProblemsOf(correct())).toEqual({});
    expect(limitOf(correct())).toBe(1500);
  });

  it.each([
    ['500', undefined],
    ['500.00', undefined],
    ['10000', undefined],
    ['9900', undefined],
    ['499', 'OUT_OF_RANGE'],
    ['400', 'OUT_OF_RANGE'],
    ['10100', 'OUT_OF_RANGE'],
    ['650', 'NOT_IN_STEPS'],
    ['1250.50', 'NOT_IN_STEPS'],
    ['abc', 'OUT_OF_RANGE'],
    ['1,500', 'OUT_OF_RANGE'],
    ['', 'MISSING'],
  ])('a limit of "%s" is %s', (requestedLimit, code) => {
    expect(overdraftProblemsOf({ ...correct(), requestedLimit }).requestedLimit).toBe(code);
  });

  it.each([
    ['C-100002', undefined],
    [' C-100002 ', undefined],
    ['100002', 'WRONG_FORMAT'],
    ['C-10002', 'WRONG_FORMAT'],
    ['', 'MISSING'],
  ])('a customer number of "%s" is %s', (customerNumber, code) => {
    expect(overdraftProblemsOf({ ...correct(), customerNumber }).customerNumber).toBe(code);
  });

  it('wants a current account', () => {
    expect(overdraftProblemsOf({ ...correct(), currentAccount: '' }).currentAccount).toBe('MISSING');
  });

  it('names every wrong field at once', () => {
    expect(Object.keys(overdraftProblemsOf({ customerNumber: '', currentAccount: '', requestedLimit: '' })).sort()).toEqual(['currentAccount', 'customerNumber', 'requestedLimit']);
  });
});
