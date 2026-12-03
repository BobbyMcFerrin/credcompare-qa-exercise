import { Router } from 'express';
import type { ApplicationInput } from '../../shared/types';
import { normalizePhone, validateApplication } from '../../shared/validation';
import { creditScoreFromSsn } from '../credit';
import type { AppContext } from '../context';
import { routeApplication } from '../routing';
import {
  acceptOffer,
  effectiveStatus,
  getApplicationByToken,
  getOffers,
  isExpired,
  saveRoutingResult,
  type ApplicationRow,
} from '../store';

/** The demo SMS code. In production this would be sent by SMS. */
export const DEMO_SMS_CODE = '123456';

function publicView(ctx: AppContext, app: ApplicationRow) {
  const location = ctx.db.get<{ name: string }>('SELECT name FROM locations WHERE id = ?', [app.location_id]);
  return {
    token: app.token,
    status: effectiveStatus(app, ctx.now()),
    merchantName: location?.name ?? '',
    firstName: app.first_name,
    lastName: app.last_name,
    phoneLast4: app.phone.slice(-4),
    email: app.email,
    treatmentCost: app.amount,
    expiresAt: app.expires_at,
    phoneVerified: app.phone_verified === 1,
  };
}

export function patientRoutes(ctx: AppContext): Router {
  const router = Router();
  const { db } = ctx;

  router.get('/:token', (req, res) => {
    const app = getApplicationByToken(db, req.params.token);
    if (!app) return res.status(404).json({ error: 'Application link not found' });
    if (isExpired(app, ctx.now())) {
      return res.status(410).json({ error: 'This application link has expired', expiresAt: app.expires_at });
    }
    res.json(publicView(ctx, app));
  });

  router.post('/:token/verify-phone', (req, res) => {
    const app = getApplicationByToken(db, req.params.token);
    if (!app) return res.status(404).json({ error: 'Application link not found' });
    if (String(req.body?.code ?? '') !== DEMO_SMS_CODE) {
      return res.status(400).json({ error: 'The code is incorrect' });
    }
    db.run('UPDATE applications SET phone_verified = 1 WHERE id = ?', [app.id]);
    res.json({ verified: true });
  });

  router.post('/:token/submit', (req, res) => {
    const app = getApplicationByToken(db, req.params.token);
    if (!app) return res.status(404).json({ error: 'Application link not found' });
    if (app.status !== 'link_sent') {
      return res.status(409).json({ error: 'This application was already submitted' });
    }
    if (app.phone_verified !== 1) {
      return res.status(403).json({ error: 'Verify your phone number first' });
    }

    const input = (req.body ?? {}) as ApplicationInput;
    const errors = validateApplication(input, ctx.now());
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: 'Some fields are invalid', fields: errors });
    }

    const amount = Number(input.treatmentCost);
    const annualIncome = Number(input.annualIncome);
    const requestedTerm = Number(input.requestedTerm);
    const creditScore = creditScoreFromSsn(input.ssn);

    const result = db.transaction(() => {
      db.run(
        `UPDATE applications SET submitted_at = ?, first_name = ?, last_name = ?, guardian_name = ?, date_of_birth = ?,
           phone = ?, email = ?, ssn = ?, annual_income = ?, street = ?, city = ?, state = ?, zip = ?, housing_status = ?,
           amount = ?, requested_term = ?, credit_score = ?
         WHERE id = ?`,
        [
          ctx.now().toISOString(),
          input.firstName.trim(),
          input.lastName.trim(),
          input.guardianName?.trim() || null,
          input.dateOfBirth,
          normalizePhone(input.phone),
          input.email.trim(),
          input.ssn,
          annualIncome,
          input.street.trim(),
          input.city.trim(),
          input.state,
          input.zip,
          input.housingStatus,
          amount,
          requestedTerm,
          creditScore,
          app.id,
        ],
      );
      const routed = routeApplication({ creditScore, annualIncome, amount, requestedTerm }, ctx.lenders);
      saveRoutingResult(db, app.id, routed);
      return routed;
    });

    res.status(201).json({ status: result.outcome, offers: getOffers(db, app.id) });
  });

  router.get('/:token/offers', (req, res) => {
    const app = getApplicationByToken(db, req.params.token);
    if (!app) return res.status(404).json({ error: 'Application link not found' });
    res.json({ ...publicView(ctx, app), offers: getOffers(db, app.id) });
  });

  router.post('/:token/accept', (req, res) => {
    const app = getApplicationByToken(db, req.params.token);
    if (!app) return res.status(404).json({ error: 'Application link not found' });
    if (app.status !== 'approved') {
      return res.status(409).json({ error: 'There is no open offer to accept on this application' });
    }
    const offerId = Number(req.body?.offerId);
    const offer = getOffers(db, app.id).find((o) => o.id === offerId);
    if (!offer) return res.status(404).json({ error: 'Offer not found' });
    acceptOffer(db, app, offer.id, ctx.now());
    res.json({ status: 'accepted', offer: { ...offer, accepted: true } });
  });

  return router;
}
