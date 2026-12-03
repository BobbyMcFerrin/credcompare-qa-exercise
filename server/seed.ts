import type { Db } from './db';
import { insertLenders, LENDERS } from './lenders';
import { routeApplication } from './routing';
import { acceptOffer, addRefund, createLink, getApplication, getOffers, saveRoutingResult } from './store';

/** Small deterministic random generator, so every start produces the same data set. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const LOCATIONS = [
  { id: 1, name: 'Riverside Dental · Manhattan', city: 'New York', state: 'NY', zips: ['10011', '10016', '10024', '10028'], area: '212' },
  { id: 2, name: 'Riverside Dental · Brooklyn', city: 'Brooklyn', state: 'NY', zips: ['11201', '11211', '11215', '11238'], area: '718' },
  { id: 3, name: 'Riverside Dental · Hoboken', city: 'Hoboken', state: 'NJ', zips: ['07030'], area: '201' },
];

const STAFF = [
  { id: 1, name: 'Maya Cohen', locationId: 1, weight: 18, takeRate: 0.72 },
  { id: 2, name: 'Daniel Reyes', locationId: 1, weight: 13, takeRate: 0.55 },
  { id: 3, name: 'Priya Natarajan', locationId: 2, weight: 16, takeRate: 0.66 },
  { id: 4, name: 'Tom Becker', locationId: 2, weight: 9, takeRate: 0.42 },
  { id: 5, name: 'Lena Okafor', locationId: 3, weight: 14, takeRate: 0.6 },
  { id: 6, name: 'Sam Whitfield', locationId: 3, weight: 8, takeRate: 0.5 },
  { id: 7, name: 'Noa Levi', locationId: 1, weight: 22, takeRate: 0.78 },
];

const FIRST_NAMES = [
  'James', 'Olivia', 'Liam', 'Emma', 'Noah', 'Ava', 'Elijah', 'Sophia', 'Mateo', 'Isabella',
  'Lucas', 'Mia', 'Ethan', 'Amelia', 'Aiden', 'Harper', 'Jackson', 'Evelyn', 'Sebastian', 'Abigail',
  'Mason', 'Emily', 'Logan', 'Ella', 'Owen', 'Chloe', 'Samuel', 'Grace', 'Jacob', 'Zoe',
  'Carlos', 'Fatima', 'Dmitri', 'Aisha', 'Kenji', 'Priyanka', 'Omar', 'Leah', 'Andre', 'Rosa',
];

const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez',
  'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin',
  'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson',
  'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Nguyen', 'Hill', 'Flores', 'Green',
];

const STREETS = ['Bleecker St', 'Atlantic Ave', 'Washington St', 'Court St', 'Hudson St', 'Bedford Ave', 'Park Ave', 'Bloomfield St', 'Smith St', 'Columbus Ave'];
const TREATMENT_COSTS = [650, 900, 1200, 1500, 1850, 2400, 2900, 3200, 3900, 4500, 5200, 6000, 6800, 7500, 8200, 9800, 11500, 13900, 16000, 18500, 22000];
const REFUND_REASONS = ['Treatment plan changed', 'Patient cancelled the procedure', 'Billing adjustment', 'Insurance covered part of the treatment'];

export const SEED_APPLICATIONS = 347;

export function seed(db: Db, now: Date = new Date()): void {
  const rand = mulberry32(20261203);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
  const between = (min: number, max: number) => min + rand() * (max - min);
  const int = (min: number, max: number) => Math.floor(between(min, max + 1));
  const weighted = <T extends { weight: number }>(items: T[]): T => {
    const total = items.reduce((s, i) => s + i.weight, 0);
    let r = rand() * total;
    for (const item of items) {
      r -= item.weight;
      if (r <= 0) return item;
    }
    return items[items.length - 1];
  };
  const tokenChars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const token = () => Array.from({ length: 12 }, () => pick(tokenChars.split(''))).join('');
  const before = (d: Date) => new Date(Math.min(d.getTime(), now.getTime() - 5 * 60 * 1000));

  db.transaction(() => {
    for (const l of LOCATIONS) db.run('INSERT INTO locations (id, name) VALUES (?, ?)', [l.id, l.name]);
    for (const s of STAFF) db.run('INSERT INTO staff (id, name, location_id) VALUES (?, ?, ?)', [s.id, s.name, s.locationId]);
    insertLenders(db);

    // Creation times, oldest first, so that ids grow with time. A few are from today.
    const createdTimes = Array.from({ length: SEED_APPLICATIONS }, (_, i) =>
      i < 6 ? now.getTime() - between(0.2, 7) * HOUR : now.getTime() - between(0.3, 120) * DAY,
    ).sort((a, b) => a - b);

    for (const createdMs of createdTimes) {
      const createdAt = new Date(createdMs);
      const staff = weighted(STAFF);
      const location = LOCATIONS.find((l) => l.id === staff.locationId)!;
      const firstName = pick(FIRST_NAMES);
      const lastName = pick(LAST_NAMES);
      const phone = `${location.area}55501${int(0, 99).toString().padStart(2, '0')}`;
      const email = `${firstName}.${lastName}${int(1, 99)}@example.com`.toLowerCase();
      const amount = pick(TREATMENT_COSTS);

      const { id } = createLink(db, {
        token: token(),
        staffId: staff.id,
        locationId: location.id,
        firstName,
        lastName,
        phone,
        email,
        amount,
        createdAt,
      });

      const ageDays = (now.getTime() - createdMs) / DAY;
      const stillOpen = rand() < (ageDays <= 30 ? 0.18 : 0.09);
      if (stillOpen) continue;

      // The patient filled in the application.
      const segment = rand();
      const creditScore = segment < 0.35 ? int(700, 835) : segment < 0.7 ? int(600, 699) : int(480, 599);
      const annualIncome =
        Math.round((segment < 0.35 ? between(45_000, 180_000) : segment < 0.7 ? between(26_000, 90_000) : between(14_000, 60_000)) / 500) * 500;
      const minor = rand() < 0.03;
      const age = minor ? int(14, 17) : int(18, 78);
      const dob = new Date(now.getTime() - age * 365.25 * DAY - int(1, 300) * DAY).toISOString().slice(0, 10);
      const ssn = `9${int(0, 99).toString().padStart(2, '0')}-${int(10, 99)}-${int(1, 9)}${creditScore.toString().padStart(3, '0')}`;
      const submittedAt = before(new Date(createdMs + between(0.1, 72) * HOUR));
      const requestedTerm = pick([12, 24, 24, 36, 36, 48, 60]);

      db.run(
        `UPDATE applications SET phone_verified = 1, submitted_at = ?, guardian_name = ?, date_of_birth = ?, ssn = ?,
           annual_income = ?, street = ?, city = ?, state = ?, zip = ?, housing_status = ?, requested_term = ?, credit_score = ?
         WHERE id = ?`,
        [
          submittedAt.toISOString(),
          minor ? `${pick(FIRST_NAMES)} ${lastName}` : null,
          dob,
          ssn,
          annualIncome,
          `${int(1, 480)} ${pick(STREETS)}`,
          location.city,
          location.state,
          pick(location.zips),
          rand() < 0.55 ? 'rent' : rand() < 0.8 ? 'own' : 'other',
          requestedTerm,
          creditScore,
          id,
        ],
      );

      const result = routeApplication({ creditScore, annualIncome, amount, requestedTerm }, LENDERS);
      saveRoutingResult(db, id, result);
      if (result.outcome !== 'approved' || rand() > staff.takeRate) continue;

      // The patient accepted an offer, usually the cheapest one.
      const offers = getOffers(db, id).sort((a, b) => a.apr - b.apr);
      const chosen = rand() < 0.8 ? offers[0] : pick(offers);
      const acceptedAt = before(new Date(submittedAt.getTime() + between(0.2, 48) * HOUR));
      acceptOffer(db, getApplication(db, id)!, chosen.id, acceptedAt);

      if (rand() < 0.09) {
        const app = getApplication(db, id)!;
        const full = rand() < 0.3;
        const refund = full ? amount : Math.round(amount * between(0.1, 0.5) * 100) / 100;
        addRefund(db, app, refund, pick(REFUND_REASONS), before(new Date(acceptedAt.getTime() + between(1, 20) * DAY)));
      }
    }
  });
}
