import { randomBytes } from 'node:crypto';
import type { Decision, Lender, Offer } from '../shared/types';
import type { Db } from './db';
import type { RoutingResult } from './routing';

export const LINK_VALID_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** SQL expression for the status shown to users: an unused link past its expiry is "expired". */
export const STATUS_SQL = `CASE WHEN a.status = 'link_sent' AND a.expires_at <= ? THEN 'expired' ELSE a.status END`;

export interface ApplicationRow {
  id: number;
  token: string;
  staff_id: number;
  location_id: number;
  status: string;
  created_at: string;
  expires_at: string;
  phone_verified: number;
  submitted_at: string | null;
  accepted_at: string | null;
  first_name: string;
  last_name: string;
  guardian_name: string | null;
  date_of_birth: string | null;
  phone: string;
  email: string;
  ssn: string | null;
  annual_income: number | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  housing_status: string | null;
  amount: number;
  requested_term: number | null;
  credit_score: number | null;
  funded_amount: number | null;
}

export function newToken(): string {
  return randomBytes(9).toString('base64url');
}

export interface NewLink {
  token?: string;
  staffId: number;
  locationId: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  amount: number;
  createdAt: Date;
}

export function createLink(db: Db, link: NewLink): { id: number; token: string; expiresAt: string } {
  const token = link.token ?? newToken();
  const expiresAt = new Date(link.createdAt.getTime() + LINK_VALID_DAYS * DAY_MS).toISOString();
  const id = db.run(
    `INSERT INTO applications (token, staff_id, location_id, status, created_at, expires_at, first_name, last_name, phone, email, amount)
     VALUES (?, ?, ?, 'link_sent', ?, ?, ?, ?, ?, ?, ?)`,
    [
      token,
      link.staffId,
      link.locationId,
      link.createdAt.toISOString(),
      expiresAt,
      link.firstName,
      link.lastName,
      link.phone,
      link.email,
      link.amount,
    ],
  );
  return { id, token, expiresAt };
}

export function getApplicationByToken(db: Db, token: string): ApplicationRow | undefined {
  return db.get<ApplicationRow>('SELECT * FROM applications WHERE token = ?', [token]);
}

export function getApplication(db: Db, id: number): ApplicationRow | undefined {
  return db.get<ApplicationRow>('SELECT * FROM applications WHERE id = ?', [id]);
}

export function isExpired(app: ApplicationRow, now: Date): boolean {
  return app.status === 'link_sent' && new Date(app.expires_at).getTime() <= now.getTime();
}

export function effectiveStatus(app: ApplicationRow, now: Date): string {
  return isExpired(app, now) ? 'expired' : app.status;
}

/** Stores the routing result (decisions and offers) and moves the application to approved / declined. */
export function saveRoutingResult(db: Db, applicationId: number, result: RoutingResult): void {
  for (const d of result.decisions) {
    db.run(
      'INSERT INTO decisions (application_id, step, lender_id, tier, approved, reasons) VALUES (?, ?, ?, ?, ?, ?)',
      [applicationId, d.step, d.lenderId, d.tier, d.approved ? 1 : 0, JSON.stringify(d.reasons)],
    );
  }
  for (const o of result.offers) {
    db.run(
      `INSERT INTO offers (application_id, lender_id, tier, apr, term_months, amount, monthly_payment, total_repayment, swap)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [applicationId, o.lenderId, o.tier, o.apr, o.termMonths, o.amount, o.monthlyPayment, o.totalRepayment, o.swap ? 1 : 0],
    );
  }
  db.run('UPDATE applications SET status = ? WHERE id = ?', [result.outcome, applicationId]);
}

export function getOffers(db: Db, applicationId: number): Offer[] {
  return db
    .all<{
      id: number;
      lender_id: number;
      lender_name: string;
      tier: number;
      apr: number;
      term_months: number;
      amount: number;
      monthly_payment: number;
      total_repayment: number;
      swap: number;
      accepted: number;
    }>(
      `SELECT o.*, l.name AS lender_name FROM offers o JOIN lenders l ON l.id = o.lender_id
       WHERE o.application_id = ? ORDER BY o.id`,
      [applicationId],
    )
    .map((o) => ({
      id: o.id,
      lenderId: o.lender_id,
      lenderName: o.lender_name,
      tier: o.tier,
      apr: o.apr,
      termMonths: o.term_months,
      amount: o.amount,
      monthlyPayment: o.monthly_payment,
      totalRepayment: o.total_repayment,
      swap: o.swap === 1,
      accepted: o.accepted === 1,
    }));
}

export function getDecisions(db: Db, applicationId: number): Decision[] {
  return db
    .all<{ step: number; lender_id: number; lender_name: string; tier: number; approved: number; reasons: string }>(
      `SELECT d.*, l.name AS lender_name FROM decisions d JOIN lenders l ON l.id = d.lender_id
       WHERE d.application_id = ? ORDER BY d.step`,
      [applicationId],
    )
    .map((d) => ({
      step: d.step,
      lenderId: d.lender_id,
      lenderName: d.lender_name,
      tier: d.tier,
      approved: d.approved === 1,
      reasons: JSON.parse(d.reasons) as string[],
    }));
}

export function acceptOffer(db: Db, app: ApplicationRow, offerId: number, at: Date): void {
  const offer = db.get<{ amount: number }>('SELECT amount FROM offers WHERE id = ? AND application_id = ?', [
    offerId,
    app.id,
  ]);
  if (!offer) throw new Error('Offer not found');
  db.run('UPDATE offers SET accepted = 1 WHERE id = ?', [offerId]);
  db.run(`UPDATE applications SET status = 'accepted', accepted_at = ?, funded_amount = ? WHERE id = ?`, [
    at.toISOString(),
    offer.amount,
    app.id,
  ]);
}

export function refundedTotal(db: Db, applicationId: number): number {
  const row = db.get<{ total: number | null }>('SELECT SUM(amount) AS total FROM refunds WHERE application_id = ?', [
    applicationId,
  ]);
  return Math.round((row?.total ?? 0) * 100) / 100;
}

export function addRefund(db: Db, app: ApplicationRow, amount: number, reason: string, at: Date): number {
  const id = db.run('INSERT INTO refunds (application_id, amount, reason, created_at) VALUES (?, ?, ?, ?)', [
    app.id,
    amount,
    reason,
    at.toISOString(),
  ]);
  if (refundedTotal(db, app.id) >= (app.funded_amount ?? 0)) {
    db.run(`UPDATE applications SET status = 'refunded' WHERE id = ?`, [app.id]);
  }
  return id;
}

export function lenderById(lenders: Lender[], id: number): Lender | undefined {
  return lenders.find((l) => l.id === id);
}
