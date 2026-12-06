# CredCompare Lite

A small multi-lender **patient financing** app, built for a QA exercise.

A clinic (the *provider*) sends a patient an application link. The patient verifies their phone, fills in an
application, and CredCompare routes it to a network of lenders, prime lenders first. The patient gets
conditional offers and accepts one. The provider follows everything in a portal: a conversion dashboard,
a long applications list, application details and refunds.

> All data is fictional and generated. There are no real lenders, patients, SMS messages or credit checks.

## Run it

You need **Node.js 24 LTS** (22.12 or newer works) and **Google Chrome**.

```bash
git clone <repository-url>
cd credcompare-qa-exercise
npm install
npm run dev
```

| What | Where |
|------|-------|
| Web app | http://localhost:5175 |
| API (for Postman, Bruno or Insomnia) | http://localhost:3001/api |

`npm run dev` starts both the API server and the web app. Stop it with `Ctrl+C`.

The data lives in memory (SQLite), and the same demo data set is loaded every time the server starts. You can
also reload it from the home page (**Reset demo data**) or with `POST /api/admin/reset`.

### Today's applications

The demo data covers the last four months. To add fresh applications from today, in different stages, run this
in a second terminal while the app is running:

```bash
npm run data
```

It resets the demo data, then adds 7 applications through the API: a link not opened yet, a verified phone with
the application not sent yet, approved applications with their offers, a declined one and an accepted (funded) one.
It prints their IDs and their patient and portal links, and also one expired link from the demo data. To add them
without resetting first: `npm run data -- --keep`.

They live in memory too: after a restart or a reset, run `npm run data` again.

If a port is already taken: `WEB_PORT=5176 API_PORT=3002 npm run dev` (on Windows PowerShell:
`$env:WEB_PORT=5176; $env:API_PORT=3002; npm run dev`).

## Tests

| Command | What it runs |
|---------|--------------|
| `npm test` | Unit and API tests (Vitest + Supertest), in `tests/` |
| `npm run test:e2e` | Browser tests (Playwright, using your installed Google Chrome), in `e2e/` |
| `npm run typecheck` | TypeScript type check |

`npm run test:e2e` starts the app by itself if it is not already running.

## Project layout

```
server/        API server (Express + SQLite in memory)
  routes/      patient.ts (the application link), merchant.ts (the provider portal)
  routing.ts   lender waterfall
  seed.ts      demo data
scripts/       prepare-data.mjs (npm run data: today's applications)
shared/        code used by both the server and the web app (validation, finance)
web/           React web app (Vite)
tests/         unit and API tests
e2e/           browser tests
```

See [API.md](API.md) for the API endpoints.

---

## Product rules (the specification)

These rules describe how the product **should** behave.

### Application links

- A provider creates a link for a patient. **A link is valid for 30 days** from the moment it is created.
- An expired link cannot be used: the patient cannot open the application, verify their phone or submit it,
  neither in the web app nor through the API.
- Before submitting, the patient must verify their phone with a 6-digit SMS code.
  **Demo: the code is always `123456`.**
- An application can be submitted only once.

### The application form

| Field | Rule |
|-------|------|
| First and last name | Required, letters |
| Date of birth | A real date, not in the future |
| Parent or guardian name | **Required when the patient is under 18** on the day they apply, optional otherwise |
| Mobile phone | 10-digit US number |
| Email | Valid email address |
| SSN | Format `123-45-6789` |
| Annual income | More than $0 |
| Address | Street, city, 2-letter state code, 5-digit ZIP code |
| Housing | Rent, own or other |
| Cost of treatment | $500 to $50,000 |
| Preferred term | 6, 12, 24, 36, 48 or 60 months |
| Consents | Credit check (FCRA), SMS and e-signature: all three required |

### Mock credit bureau

The credit score is **the last three digits of the SSN**, kept within 300 to 850. So you choose the applicant's
score: `123-45-6780` scores 780, `123-45-6650` scores 650, `123-45-6100` scores 300.

### Lenders

| Lender | Tier | Min. credit score | Min. income | Amount | Base APR | Terms (months) |
|--------|------|------------------:|------------:|--------|---------:|----------------|
| Summit Health Credit | 1 (Prime) | 720 | $50,000 | $1,000 to $25,000 | 7.99% | 12, 24, 36, 48, 60 |
| BlueOak Patient Finance | 1 (Prime) | 690 | $40,000 | $500 to $15,000 | 9.49% | 12, 24, 36 |
| Meridian Care Lending | 2 (Near-prime) | 640 | $30,000 | $500 to $12,000 | 13.99% | 12, 24, 36 |
| Harbor Installment Co. | 2 (Near-prime) | 610 | $25,000 | $500 to $10,000 | 16.99% | 6, 12, 24 |
| Second Chance Medical Credit | 3 (Subprime) | 560 | $18,000 | $500 to $6,000 | 23.99% | 6, 12, 24 |
| Keystone Revolving | 3 (Subprime) | 500 | $15,000 | $300 to $4,000 | 28.99% | 6, 12 |

A lender approves when the applicant meets **all** of its minimums and the amount is within its range.
Otherwise it declines and gives every reason that applies.

### Routing (the waterfall)

1. The application goes to **every lender of tier 1** first.
2. If at least one tier 1 lender approves, routing stops: each approving lender makes one offer.
3. If the whole tier declines, the application is **swapped** down to **tier 2**, and so on: tier 1, then 2, then 3.
4. If no tier approves, the application is declined.

An offer is a **swap** when an earlier lender declined the application before this lender approved it.

### Offers

- **APR** = the lender's base APR + 0.03 for each point the score is below (lender minimum + 60), rounded to
  2 decimals. Example: Summit, score 740 → 7.99 + 0.03 × (780 − 740) = 9.19%.
- **Term**: the patient's preferred term if the lender offers it, otherwise the lender's closest term
  (the shorter one on a tie).
- **Monthly payment**: the standard amortized loan payment, **rounded to the nearest cent**:
  `P × r / (1 − (1 + r)^−n)`, where `P` is the amount, `r` = APR / 100 / 12 and `n` is the term in months.
- **Total of payments** = monthly payment × term.
- The offers page lists the offers from the lowest APR to the highest, and marks the offer with the
  **lowest APR** with a "Lowest APR" badge.
- The patient chooses one offer and confirms it. The application is then *funded* with **the offer the patient
  chose**, for the offer amount.

### Application statuses

| Status | Meaning |
|--------|---------|
| Link sent | Link created, the patient has not submitted yet |
| Expired | Link sent, not submitted, and more than 30 days old |
| Approved | Submitted, has offers, none accepted yet |
| Declined | Submitted, no lender approved |
| Accepted | The patient accepted an offer (funded) |
| Refunded | Accepted, and refunds equal the funded amount |

### Provider portal

- **Applications list**: search (patient name, email or ID), filters (status, staff member, location,
  created date **From** and **To**, both **inclusive**, as UTC calendar days), sorting by column, and paging
  (10, 25, 50 or 100 rows). Every application must be reachable through the pages. The list says which rows are
  on screen, for example "Showing 26–50 of 347".
- **Dashboard**:
  - *Filters*: a date range and a location. Every number on the dashboard follows both filters.
  - *Approval rate* = approved ÷ submitted applications.
  - *Take-rate* = accepted ÷ **approved** applications.
  - *Approved* counts the applications that got at least one offer (approved, accepted or refunded).
  - *Accepted* counts accepted and refunded applications.
- **Refunds**: only for accepted (funded) applications. Partial refunds are allowed, but the **total of all
  refunds can never be more than the funded amount**. When refunds reach the funded amount, the status
  becomes Refunded. After a refund, the refunded total, the refundable amount and the list of refunds update right
  away.
- **Privacy**: the provider portal shows the SSN masked (`***-**-6789`). **The full SSN must never leave the
  server**: not in a page, not in an API response.
