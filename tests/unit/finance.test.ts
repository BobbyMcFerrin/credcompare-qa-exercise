import { describe, expect, it } from 'vitest';
import { monthlyPayment, totalRepayment } from '../../shared/finance';

describe('monthlyPayment', () => {
  it('calculates the monthly payment', () => {
    // Value checked on the offers page
    expect(monthlyPayment(10000, 7.99, 36)).toBe(313.31);
  });

  it('works with 0% APR', () => {
    expect(monthlyPayment(1200, 0, 12)).toBe(100);
  });

  it('returns a number', () => {
    expect(typeof monthlyPayment(5000, 13.99, 24)).toBe('number');
  });
});

describe('totalRepayment', () => {
  it('multiplies the payment by the term', () => {
    expect(totalRepayment(100, 12)).toBe(1200);
  });
});
