import { monthlyPayment, round2, totalRepayment } from '../shared/finance';
import type { Lender } from '../shared/types';

export interface RoutingInput {
  creditScore: number;
  annualIncome: number;
  amount: number;
  requestedTerm: number;
}

export interface RoutedDecision {
  step: number;
  lenderId: number;
  tier: number;
  approved: boolean;
  reasons: string[];
}

export interface RoutedOffer {
  lenderId: number;
  tier: number;
  apr: number;
  termMonths: number;
  amount: number;
  monthlyPayment: number;
  totalRepayment: number;
  swap: boolean;
}

export interface RoutingResult {
  outcome: 'approved' | 'declined';
  decisions: RoutedDecision[];
  offers: RoutedOffer[];
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

/** Why a lender declines this applicant. An empty list means the lender approves. */
export function declineReasons(lender: Lender, input: RoutingInput): string[] {
  const reasons: string[] = [];
  if (input.creditScore < lender.minCreditScore) {
    reasons.push(`Credit score ${input.creditScore} is below the lender minimum of ${lender.minCreditScore}`);
  }
  if (input.annualIncome < lender.minIncome) {
    reasons.push(`Annual income ${money(input.annualIncome)} is below the lender minimum of ${money(lender.minIncome)}`);
  }
  if (input.amount > lender.maxAmount) {
    reasons.push(`Amount ${money(input.amount)} is above the lender maximum of ${money(lender.maxAmount)}`);
  }
  if (input.amount < lender.minAmount) {
    reasons.push(`Amount ${money(input.amount)} is below the lender minimum of ${money(lender.minAmount)}`);
  }
  return reasons;
}

/** Risk-based pricing: applicants near the lender's minimum score pay up to 1.8% more. */
export function priceApr(lender: Lender, creditScore: number): number {
  const margin = Math.max(0, lender.minCreditScore + 60 - creditScore);
  return round2(lender.baseApr + margin * 0.03);
}

/** The requested term if the lender offers it, otherwise the closest term (shorter wins a tie). */
export function pickTerm(lender: Lender, requestedTerm: number): number {
  return [...lender.terms].sort(
    (a, b) => Math.abs(a - requestedTerm) - Math.abs(b - requestedTerm) || a - b,
  )[0];
}

/**
 * Waterfall routing: the application is sent to every lender of the best tier first.
 * If at least one lender of the tier approves, their offers are returned. If the whole
 * tier declines, the application is swapped down to the next tier.
 */
export function routeApplication(input: RoutingInput, lenders: Lender[]): RoutingResult {
  const tiers = [...new Set(lenders.map((l) => l.tier))].sort((a, b) => a - b);
  const decisions: RoutedDecision[] = [];
  let step = 0;

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    const approvedBy: Lender[] = [];

    for (const lender of lenders.filter((l) => l.tier === tier)) {
      const reasons = declineReasons(lender, input);
      step += 1;
      decisions.push({ step, lenderId: lender.id, tier, approved: reasons.length === 0, reasons });
      if (reasons.length === 0) approvedBy.push(lender);
    }

    if (approvedBy.length > 0) {
      const swap = decisions.some((d) => !d.approved);
      const offers = approvedBy.map((lender) => {
        const apr = priceApr(lender, input.creditScore);
        const termMonths = pickTerm(lender, input.requestedTerm);
        const monthly = monthlyPayment(input.amount, apr, termMonths);
        return {
          lenderId: lender.id,
          tier,
          apr,
          termMonths,
          amount: input.amount,
          monthlyPayment: monthly,
          totalRepayment: totalRepayment(monthly, termMonths),
          swap,
        };
      });
      return { outcome: 'approved', decisions, offers };
    }

    // Nobody in this tier approved: swap the application to the next tier down.
    const nextTier = tiers[t + 1];
    if (nextTier === undefined) break;
    t = tiers.indexOf(nextTier);
  }

  return { outcome: 'declined', decisions, offers: [] };
}
