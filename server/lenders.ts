import type { Lender } from '../shared/types';
import type { Db } from './db';

/** The lender network. Tier 1 = prime, tier 2 = near-prime, tier 3 = subprime. */
export const LENDERS: Lender[] = [
  {
    id: 1,
    name: 'Summit Health Credit',
    tier: 1,
    type: 'installment',
    minCreditScore: 720,
    minIncome: 50_000,
    minAmount: 1_000,
    maxAmount: 25_000,
    baseApr: 7.99,
    terms: [12, 24, 36, 48, 60],
  },
  {
    id: 2,
    name: 'BlueOak Patient Finance',
    tier: 1,
    type: 'installment',
    minCreditScore: 690,
    minIncome: 40_000,
    minAmount: 500,
    maxAmount: 15_000,
    baseApr: 9.49,
    terms: [12, 24, 36],
  },
  {
    id: 3,
    name: 'Meridian Care Lending',
    tier: 2,
    type: 'installment',
    minCreditScore: 640,
    minIncome: 30_000,
    minAmount: 500,
    maxAmount: 12_000,
    baseApr: 13.99,
    terms: [12, 24, 36],
  },
  {
    id: 4,
    name: 'Harbor Installment Co.',
    tier: 2,
    type: 'installment',
    minCreditScore: 610,
    minIncome: 25_000,
    minAmount: 500,
    maxAmount: 10_000,
    baseApr: 16.99,
    terms: [6, 12, 24],
  },
  {
    id: 5,
    name: 'Second Chance Medical Credit',
    tier: 3,
    type: 'installment',
    minCreditScore: 560,
    minIncome: 18_000,
    minAmount: 500,
    maxAmount: 6_000,
    baseApr: 23.99,
    terms: [6, 12, 24],
  },
  {
    id: 6,
    name: 'Keystone Revolving',
    tier: 3,
    type: 'revolving',
    minCreditScore: 500,
    minIncome: 15_000,
    minAmount: 300,
    maxAmount: 4_000,
    baseApr: 28.99,
    terms: [6, 12],
  },
];

export const TIER_LABELS: Record<number, string> = {
  1: 'Prime',
  2: 'Near-prime',
  3: 'Subprime',
};

export function insertLenders(db: Db): void {
  for (const l of LENDERS) {
    db.run(
      `INSERT INTO lenders (id, name, tier, type, min_credit_score, min_income, min_amount, max_amount, base_apr, terms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [l.id, l.name, l.tier, l.type, l.minCreditScore, l.minIncome, l.minAmount, l.maxAmount, l.baseApr, JSON.stringify(l.terms)],
    );
  }
}

export function loadLenders(db: Db): Lender[] {
  return db
    .all<{
      id: number;
      name: string;
      tier: number;
      type: 'installment' | 'revolving';
      min_credit_score: number;
      min_income: number;
      min_amount: number;
      max_amount: number;
      base_apr: number;
      terms: string;
    }>('SELECT * FROM lenders ORDER BY tier, id')
    .map((r) => ({
      id: r.id,
      name: r.name,
      tier: r.tier,
      type: r.type,
      minCreditScore: r.min_credit_score,
      minIncome: r.min_income,
      minAmount: r.min_amount,
      maxAmount: r.max_amount,
      baseApr: r.base_apr,
      terms: JSON.parse(r.terms) as number[],
    }));
}
