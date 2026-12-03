import { Router } from 'express';
import type { SqlValue } from 'sql.js';
import { STATUS_LABELS } from '../../shared/types';
import { isValidEmail, isValidPhone, MAX_TREATMENT_COST, MIN_TREATMENT_COST, normalizePhone } from '../../shared/validation';
import type { AppContext } from '../context';
import { TIER_LABELS } from '../lenders';
import {
  addRefund,
  createLink,
  effectiveStatus,
  getApplication,
  getDecisions,
  getOffers,
  refundedTotal,
  STATUS_SQL,
} from '../store';

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZES = [10, 25, 50, 100];
const SORT_COLUMNS: Record<string, string> = {
  id: 'id',
  createdAt: 'created_at',
  patient: 'patient_name',
  amount: 'amount',
  status: 'status',
  staff: 'staff_name',
  location: 'location_name',
};

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const isIsoDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const nextDay = (day: string) => new Date(new Date(`${day}T00:00:00Z`).getTime() + DAY_MS).toISOString();

export function merchantRoutes(ctx: AppContext): Router {
  const router = Router();
  const { db } = ctx;

  router.get('/meta', (_req, res) => {
    res.json({
      locations: db.all('SELECT id, name FROM locations ORDER BY id'),
      staff: db.all('SELECT id, name, location_id AS locationId FROM staff ORDER BY name'),
      lenders: ctx.lenders.map((l) => ({ ...l, tierLabel: TIER_LABELS[l.tier] })),
      statuses: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
    });
  });

  router.post('/links', (req, res) => {
    const body = req.body ?? {};
    const fields: Record<string, string> = {};
    const firstName = String(body.firstName ?? '').trim();
    const lastName = String(body.lastName ?? '').trim();
    const amount = Number(body.treatmentCost);
    const staff = db.get<{ id: number; location_id: number }>('SELECT id, location_id FROM staff WHERE id = ?', [
      Number(body.staffId),
    ]);

    if (!firstName) fields.firstName = 'First name is required';
    if (!lastName) fields.lastName = 'Last name is required';
    if (!isValidPhone(String(body.phone ?? ''))) fields.phone = 'Enter a 10-digit US phone number';
    if (!isValidEmail(String(body.email ?? ''))) fields.email = 'Enter a valid email address';
    if (!Number.isFinite(amount) || amount < MIN_TREATMENT_COST || amount > MAX_TREATMENT_COST) {
      fields.treatmentCost = `Treatment cost must be between $${MIN_TREATMENT_COST} and $${MAX_TREATMENT_COST}`;
    }
    if (!staff) fields.staffId = 'Choose a staff member';
    if (Object.keys(fields).length > 0 || !staff) {
      return res.status(400).json({ error: 'Some fields are invalid', fields });
    }

    const link = createLink(db, {
      staffId: staff.id,
      locationId: staff.location_id,
      firstName,
      lastName,
      phone: normalizePhone(body.phone),
      email: String(body.email).trim(),
      amount,
      createdAt: ctx.now(),
    });
    res.status(201).json({ id: link.id, token: link.token, link: `/apply/${link.token}`, expiresAt: link.expiresAt });
  });

  router.get('/applications', (req, res) => {
    const q = req.query;
    const where: string[] = [];
    const params: SqlValue[] = [ctx.now().toISOString()];

    if (typeof q.q === 'string' && q.q.trim()) {
      const term = q.q.trim();
      where.push(`(patient_name LIKE ? OR email LIKE ? OR CAST(id AS TEXT) = ?)`);
      params.push(`%${term}%`, `%${term}%`, term);
    }
    if (typeof q.status === 'string' && q.status) {
      where.push('status = ?');
      params.push(q.status);
    }
    if (q.staffId) {
      where.push('staff_id = ?');
      params.push(Number(q.staffId));
    }
    if (q.locationId) {
      where.push('location_id = ?');
      params.push(Number(q.locationId));
    }
    if (isIsoDay(q.from)) {
      where.push('created_at >= ?');
      params.push(q.from);
    }
    if (isIsoDay(q.to)) {
      where.push('created_at <= ?');
      params.push(q.to);
    }

    const sortColumn = SORT_COLUMNS[String(q.sort ?? 'createdAt')] ?? 'created_at';
    const order = String(q.order ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const pageSize = PAGE_SIZES.includes(Number(q.pageSize)) ? Number(q.pageSize) : 25;
    const page = Math.max(1, Math.floor(Number(q.page) || 1));

    const base = `
      SELECT * FROM (
        SELECT a.id, a.created_at, a.first_name || ' ' || a.last_name AS patient_name, a.email, a.amount,
               ${STATUS_SQL} AS status, a.staff_id, s.name AS staff_name, a.location_id, loc.name AS location_name,
               o.apr, o.term_months, ln.name AS lender_name
        FROM applications a
        JOIN staff s ON s.id = a.staff_id
        JOIN locations loc ON loc.id = a.location_id
        LEFT JOIN offers o ON o.application_id = a.id AND o.accepted = 1
        LEFT JOIN lenders ln ON ln.id = o.lender_id
      ) ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;

    const total = Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM (${base})`, params)?.n ?? 0);
    const totalPages = Math.max(1, Math.floor(total / pageSize));
    const rows = db.all<Record<string, SqlValue>>(
      `${base} ORDER BY ${sortColumn} ${order}, id ${order} LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        patientName: r.patient_name,
        amount: r.amount,
        status: r.status,
        staffId: r.staff_id,
        staffName: r.staff_name,
        locationId: r.location_id,
        locationName: r.location_name,
        lenderName: r.lender_name,
        apr: r.apr,
        termMonths: r.term_months,
      })),
      page,
      pageSize,
      total,
      totalPages,
    });
  });

  router.get('/applications/:id', (req, res) => {
    const app = getApplication(db, Number(req.params.id));
    if (!app) return res.status(404).json({ error: 'Application not found' });
    const staff = db.get<{ id: number; name: string }>('SELECT id, name FROM staff WHERE id = ?', [app.staff_id]);
    const location = db.get<{ id: number; name: string }>('SELECT id, name FROM locations WHERE id = ?', [app.location_id]);
    const refunds = db.all('SELECT id, amount, reason, created_at AS createdAt FROM refunds WHERE application_id = ? ORDER BY id', [
      app.id,
    ]);
    const refunded = refundedTotal(db, app.id);

    res.json({
      id: app.id,
      token: app.token,
      link: `/apply/${app.token}`,
      status: effectiveStatus(app, ctx.now()),
      createdAt: app.created_at,
      expiresAt: app.expires_at,
      submittedAt: app.submitted_at,
      acceptedAt: app.accepted_at,
      staff,
      location,
      patient: {
        firstName: app.first_name,
        lastName: app.last_name,
        guardianName: app.guardian_name,
        dateOfBirth: app.date_of_birth,
        phone: app.phone,
        email: app.email,
        ssn: app.ssn,
        annualIncome: app.annual_income,
        street: app.street,
        city: app.city,
        state: app.state,
        zip: app.zip,
        housingStatus: app.housing_status,
      },
      amount: app.amount,
      requestedTerm: app.requested_term,
      creditScore: app.credit_score,
      fundedAmount: app.funded_amount,
      decisions: getDecisions(db, app.id),
      offers: getOffers(db, app.id),
      refunds,
      refundedTotal: refunded,
      refundableAmount: Math.max(0, Math.round(((app.funded_amount ?? 0) - refunded) * 100) / 100),
    });
  });

  router.post('/applications/:id/refunds', (req, res) => {
    const app = getApplication(db, Number(req.params.id));
    if (!app) return res.status(404).json({ error: 'Application not found' });
    if (app.status !== 'accepted') {
      return res.status(409).json({ error: 'Only funded applications can be refunded' });
    }
    const amount = Number(req.body?.amount);
    const reason = String(req.body?.reason ?? '').trim();
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
      return res.status(400).json({ error: 'Enter a refund amount in dollars and cents', fields: { amount: 'Invalid amount' } });
    }
    if (amount > (app.funded_amount ?? 0)) {
      return res.status(400).json({ error: 'A refund cannot be more than the funded amount', fields: { amount: 'Too high' } });
    }
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Enter a reason for the refund', fields: { reason: 'Required' } });
    }
    const id = addRefund(db, app, amount, reason, ctx.now());
    const refunded = refundedTotal(db, app.id);
    res.status(201).json({
      id,
      amount,
      reason,
      refundedTotal: refunded,
      refundableAmount: Math.max(0, Math.round(((app.funded_amount ?? 0) - refunded) * 100) / 100),
    });
  });

  router.get('/dashboard', (req, res) => {
    const conditions: string[] = [];
    const params: SqlValue[] = [];
    if (isIsoDay(req.query.from)) {
      conditions.push('a.created_at >= ?');
      params.push(`${req.query.from}T00:00:00.000Z`);
    }
    if (isIsoDay(req.query.to)) {
      conditions.push('a.created_at < ?');
      params.push(nextDay(req.query.to));
    }
    if (req.query.locationId) {
      conditions.push('a.location_id = ?');
      params.push(Number(req.query.locationId));
    }
    const inRange = conditions.length ? conditions.join(' AND ') : '1 = 1';

    const staffRows = db.all<{
      id: number;
      name: string;
      location: string;
      links: number;
      submitted: number;
      approved: number;
      accepted: number;
      funded: number;
    }>(
      `SELECT s.id, s.name, loc.name AS location,
              COUNT(a.id) AS links,
              SUM(CASE WHEN a.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS submitted,
              SUM(CASE WHEN a.status IN ('approved', 'accepted', 'refunded') THEN 1 ELSE 0 END) AS approved,
              SUM(CASE WHEN a.status IN ('accepted', 'refunded') THEN 1 ELSE 0 END) AS accepted,
              COALESCE(SUM(a.funded_amount), 0) AS funded
       FROM staff s
       JOIN locations loc ON loc.id = s.location_id
       LEFT JOIN applications a ON a.staff_id = s.id AND ${inRange}
       GROUP BY s.id
       HAVING COUNT(a.id) > 0
       ORDER BY s.name`,
      params,
    );

    const byStaff = staffRows.map((r) => ({
      staffId: r.id,
      staffName: r.name,
      location: r.location,
      linksSent: r.links,
      submitted: r.submitted,
      approved: r.approved,
      accepted: r.accepted,
      fundedVolume: r.funded,
      approvalRate: pct(r.approved, r.submitted),
      takeRate: pct(r.accepted, r.submitted),
    }));

    const sum = (key: 'linksSent' | 'submitted' | 'approved' | 'accepted' | 'fundedVolume') =>
      byStaff.reduce((s, r) => s + r[key], 0);
    const refunded = Number(
      db.get<{ total: number }>(
        `SELECT COALESCE(SUM(r.amount), 0) AS total FROM refunds r JOIN applications a ON a.id = r.application_id WHERE ${inRange}`,
        params,
      )?.total ?? 0,
    );
    const swapApprovals = Number(
      db.get<{ n: number }>(
        `SELECT COUNT(DISTINCT a.id) AS n FROM applications a JOIN offers o ON o.application_id = a.id
         WHERE o.swap = 1 AND ${inRange}`,
        params,
      )?.n ?? 0,
    );

    const totals = {
      linksSent: sum('linksSent'),
      submitted: sum('submitted'),
      approved: sum('approved'),
      accepted: sum('accepted'),
      fundedVolume: Math.round(sum('fundedVolume') * 100) / 100,
      refundedVolume: Math.round(refunded * 100) / 100,
      swapApprovals,
      approvalRate: pct(sum('approved'), sum('submitted')),
      takeRate: pct(sum('accepted'), sum('submitted')),
    };

    const offerRows = db.all<{ apr: number; term_months: number }>(
      `SELECT o.apr, o.term_months FROM offers o JOIN applications a ON a.id = o.application_id WHERE ${inRange}`,
      params,
    );
    const aprBuckets = ['Under 10%', '10% to 15%', '15% to 20%', '20% to 25%', '25% and over'];
    const bucketOf = (apr: number) => (apr < 10 ? 0 : apr < 15 ? 1 : apr < 20 ? 2 : apr < 25 ? 3 : 4);
    const terms = [6, 12, 24, 36, 48, 60];
    const counts = aprBuckets.map(() => terms.map(() => 0));
    for (const o of offerRows) {
      const col = terms.indexOf(o.term_months);
      if (col >= 0) counts[bucketOf(o.apr)][col] += 1;
    }

    const lenderRows = db.all<{ id: number; evaluated: number; approved: number }>(
      `SELECT d.lender_id AS id, COUNT(*) AS evaluated, SUM(d.approved) AS approved
       FROM decisions d JOIN applications a ON a.id = d.application_id WHERE ${inRange} GROUP BY d.lender_id`,
      params,
    );
    const acceptedRows = db.all<{ id: number; accepted: number; volume: number }>(
      `SELECT o.lender_id AS id, COUNT(*) AS accepted, SUM(o.amount) AS volume
       FROM offers o JOIN applications a ON a.id = o.application_id WHERE o.accepted = 1 AND ${inRange} GROUP BY o.lender_id`,
      params,
    );
    const lenders = ctx.lenders.map((l) => {
      const d = lenderRows.find((r) => r.id === l.id);
      const acc = acceptedRows.find((r) => r.id === l.id);
      return {
        lenderId: l.id,
        lenderName: l.name,
        tier: l.tier,
        tierLabel: TIER_LABELS[l.tier],
        evaluated: d?.evaluated ?? 0,
        approved: d?.approved ?? 0,
        approvalRate: pct(d?.approved ?? 0, d?.evaluated ?? 0),
        accepted: acc?.accepted ?? 0,
        fundedVolume: Math.round((acc?.volume ?? 0) * 100) / 100,
      };
    });

    res.json({
      totals,
      byStaff,
      offerMatrix: { aprBuckets, terms, counts },
      lenders,
    });
  });

  return router;
}
