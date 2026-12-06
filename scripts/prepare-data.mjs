// Adds today's activity to the running app: fresh applications in different stages, through the normal API.
//
// Usage (with the app running, see README):
//   npm run data              reset the demo data, then add the applications
//   npm run data -- --keep    add them without resetting first
//
// The data lives in memory: restarting the app or "Reset demo data" removes them. Run it again then.

const API_PORT = process.env.API_PORT ?? 3001;
const WEB_PORT = process.env.WEB_PORT ?? 5175;
const API = `http://localhost:${API_PORT}/api`;
const WEB = `http://localhost:${WEB_PORT}`;
const KEEP = process.argv.includes('--keep');

async function call(path, body) {
  const res = await fetch(API + path, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} returned ${res.status}: ${data.error ?? ''}`);
  return data;
}

// Date of birth for someone whose 18th birthday is tomorrow.
function dobTurning18Tomorrow() {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() + 1);
  return `${t.getUTCFullYear() - 18}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

const applicant = (first, last, extra = {}) => ({
  firstName: first, lastName: last, guardianName: '', dateOfBirth: '1986-05-20',
  phone: '2125550100', email: `${first}.${last}@example.com`.toLowerCase(),
  street: '120 Hudson St', city: 'New York', state: 'NY', zip: '10013', housingStatus: 'rent',
  requestedTerm: 24, consentCreditCheck: true, consentSms: true, consentEsign: true,
  ...extra,
});

const APPLICATIONS = [
  { name: ['Olivia', 'Bennett'], staffId: 7, cost: 2400, stage: 'link' },
  { name: ['Marcus', 'Hale'], staffId: 1, cost: 3900, stage: 'verified' },
  { name: ['Sofia', 'Alvarez'], staffId: 3, cost: 5000, stage: 'submitted', form: { ssn: '123-45-6790', annualIncome: 95000 } },
  { name: ['Daniel', 'Kim'], staffId: 5, cost: 5000, stage: 'submitted', form: { ssn: '123-45-6650', annualIncome: 40000 } },
  { name: ['Ethan', 'Brooks'], staffId: 2, cost: 9000, stage: 'submitted', form: { ssn: '123-45-6650', annualIncome: 40000 } },
  { name: ['Grace', 'Thompson'], staffId: 6, cost: 10000, stage: 'accepted',
    form: { ssn: '123-45-6800', annualIncome: 120000, requestedTerm: 36 } },
  { name: ['Lily', 'Chen'], staffId: 4, cost: 1800, stage: 'submitted',
    form: { ssn: '123-45-6745', annualIncome: 52000, dateOfBirth: dobTurning18Tomorrow(), housingStatus: 'other' } },
];

const STAGE_LABEL = {
  link: 'Link sent, not opened yet',
  verified: 'Phone verified, application not sent yet',
};

async function create(a) {
  const [first, last] = a.name;
  const form = applicant(first, last, a.form);
  const link = await call('/merchant/links', {
    firstName: first, lastName: last, phone: form.phone, email: form.email, treatmentCost: a.cost, staffId: a.staffId,
  });
  let state = STAGE_LABEL[a.stage];
  if (a.stage !== 'link') await call(`/apply/${link.token}/verify-phone`, { code: '123456' });
  if (a.stage === 'submitted' || a.stage === 'accepted') {
    const sub = await call(`/apply/${link.token}/submit`, { ...form, treatmentCost: a.cost });
    const offers = sub.offers.map((o) => `${o.lenderName} ${o.apr}%`).join(', ');
    state = sub.status === 'declined' ? 'Declined' : `Approved: ${offers}`;
    if (a.stage === 'accepted') {
      await call(`/apply/${link.token}/accept`, { offerId: sub.offers[0].id });
      state = `Accepted (funded): ${sub.offers[0].lenderName} ${sub.offers[0].apr}%`;
    }
  }
  return { id: link.id, patient: `${first} ${last}`, cost: a.cost, state, token: link.token };
}

async function main() {
  try {
    await call('/health');
  } catch {
    throw new Error(`The API does not answer at ${API}. Start the app first: npm run dev`);
  }
  if (!KEEP) await call('/admin/reset', {});

  const rows = [];
  for (const a of APPLICATIONS) {
    try {
      rows.push(await create(a));
    } catch (err) {
      rows.push({ id: '-', patient: a.name.join(' '), cost: a.cost, state: `Not created: ${err.message}`, token: '' });
    }
  }
  const expired = (await call('/merchant/applications?status=expired&pageSize=10')).items[0];
  if (expired) {
    const details = await call(`/merchant/applications/${expired.id}`);
    rows.push({ id: expired.id, patient: expired.patientName, cost: expired.amount, state: 'Link expired', token: details.token });
  }

  const total = (await call('/merchant/applications?pageSize=10')).total;
  console.log(`\n${KEEP ? 'Added' : 'Demo data reset, then added'} today's applications. ${total} applications in total.\n`);
  console.table(rows.map((r) => ({ ID: r.id, Patient: r.patient, Amount: `$${r.cost.toLocaleString('en-US')}`, State: r.state })));
  console.log('\nLinks:');
  for (const r of rows.filter((x) => x.token)) {
    console.log(`  ${String(r.id).padEnd(4)} ${r.patient.padEnd(16)} patient: ${WEB}/apply/${r.token}   portal: ${WEB}/merchant/applications/${r.id}`);
  }
  console.log('');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
