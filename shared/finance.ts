/** Round a money amount to cents. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Fixed monthly payment of an amortized installment loan.
 * @param principal amount financed, in dollars
 * @param apr annual percentage rate, e.g. 9.99 for 9.99%
 * @param months number of monthly payments
 */
export function monthlyPayment(principal: number, apr: number, months: number): number {
  if (months <= 0) throw new Error('months must be positive');
  if (apr === 0) return round2(principal / months);
  const r = apr / 100 / 12;
  const payment = (principal * r) / (1 - Math.pow(1 + r, -months));
  return Math.floor(payment * 100) / 100;
}

export function totalRepayment(monthly: number, months: number): number {
  return round2(monthly * months);
}

export function formatMoney(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
