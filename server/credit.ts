/**
 * Mock credit bureau.
 *
 * The score is the last three digits of the SSN, clamped to the 300-850 range,
 * so testers can choose an applicant's score:
 *   123-45-6780 -> 780,  123-45-6650 -> 650,  123-45-6100 -> 300 (clamped).
 */
export function creditScoreFromSsn(ssn: string): number {
  const last3 = Number(ssn.replace(/\D/g, '').slice(-3));
  return Math.min(850, Math.max(300, last3));
}
