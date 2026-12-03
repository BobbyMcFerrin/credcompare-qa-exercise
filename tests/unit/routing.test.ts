import { describe, expect, it } from 'vitest';
import { LENDERS } from '../../server/lenders';
import { routeApplication } from '../../server/routing';

describe('routeApplication', () => {
  it('gives a prime applicant offers from prime lenders', () => {
    const result = routeApplication({ creditScore: 780, annualIncome: 90000, amount: 5000, requestedTerm: 24 }, LENDERS);
    expect(result.outcome).toBe('approved');
    expect(result.offers.length).toBe(2);
    expect(result.offers.every((o) => o.tier === 1)).toBe(true);
  });

  it('gives a subprime applicant offers', () => {
    const result = routeApplication({ creditScore: 570, annualIncome: 25000, amount: 3000, requestedTerm: 12 }, LENDERS);
    expect(result.outcome).toBe('approved');
    expect(result.offers.length).toBeGreaterThan(0);
  });

  it('declines a very low score', () => {
    const result = routeApplication({ creditScore: 450, annualIncome: 25000, amount: 3000, requestedTerm: 12 }, LENDERS);
    expect(result.outcome).toBe('declined');
  });
});
