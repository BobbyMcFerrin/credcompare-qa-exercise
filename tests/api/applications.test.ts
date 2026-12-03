import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';

let app: Awaited<ReturnType<typeof createApp>>['app'];

beforeAll(async () => {
  ({ app } = await createApp());
});

describe('GET /api/merchant/applications', () => {
  it('returns applications', async () => {
    const res = await request(app).get('/api/merchant/applications');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
  });

  it('filters by status', async () => {
    const res = await request(app).get('/api/merchant/applications?status=declined');
    expect(res.status).toBe(200);
    expect(res.body.items[0].status).toBe('declined');
  });

  it('returns the second page', async () => {
    const res = await request(app).get('/api/merchant/applications?page=2');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(25);
  });
});

describe('GET /api/merchant/dashboard', () => {
  it('returns the totals', async () => {
    const res = await request(app).get('/api/merchant/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.totals).toBeDefined();
    expect(res.body.byStaff.length).toBeGreaterThan(0);
  });
});
