import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { SEED_APPLICATIONS } from '../../server/seed';

let app: Awaited<ReturnType<typeof createApp>>['app'];
let token: string;

const applicant = {
  firstName: 'Jane',
  lastName: 'Tester',
  dateOfBirth: '1985-04-12',
  phone: '2125550199',
  email: 'jane.tester@example.com',
  ssn: '123-45-6780',
  annualIncome: 85000,
  street: '10 Main St',
  city: 'New York',
  state: 'NY',
  zip: '10011',
  housingStatus: 'rent',
  treatmentCost: 5000,
  requestedTerm: 24,
  consentCreditCheck: true,
  consentSms: true,
  consentEsign: true,
};

beforeAll(async () => {
  ({ app } = await createApp());
});

describe('patient application', () => {
  it('happy path', async () => {
    const link = await request(app).post('/api/merchant/links').send({
      firstName: 'Jane',
      lastName: 'Tester',
      phone: '2125550199',
      email: 'jane.tester@example.com',
      treatmentCost: 5000,
      staffId: 1,
    });
    expect(link.status).toBe(201);
    token = link.body.token;

    const verify = await request(app).post(`/api/apply/${token}/verify-phone`).send({ code: '123456' });
    expect(verify.status).toBe(200);

    const submit = await request(app).post(`/api/apply/${token}/submit`).send(applicant);
    expect(submit.status).toBe(201);
    expect(submit.body.offers.length).toBeGreaterThan(0);
  });

  it('the new application is in the list', async () => {
    const res = await request(app).get('/api/merchant/applications');
    expect(res.body.total).toBe(SEED_APPLICATIONS + 1);
  });

  it('rejects a wrong SMS code', async () => {
    const res = await request(app).post(`/api/apply/${token}/verify-phone`).send({ code: '000000' });
    expect(res.status).toBe(400);
  });

  it('rejects an invalid SSN', async () => {
    const link = await request(app).post('/api/merchant/links').send({
      firstName: 'Bad',
      lastName: 'Ssn',
      phone: '2125550198',
      email: 'bad.ssn@example.com',
      treatmentCost: 2000,
      staffId: 2,
    });
    await request(app).post(`/api/apply/${link.body.token}/verify-phone`).send({ code: '123456' });
    const res = await request(app)
      .post(`/api/apply/${link.body.token}/submit`)
      .send({ ...applicant, ssn: '123456789' });
    expect(res.status).toBe(400);
  });
});
