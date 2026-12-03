# API

Base URL: `http://localhost:3001/api` (the web app also proxies `http://localhost:5173/api`).
Requests and responses are JSON. Errors look like `{ "error": "message", "fields": { "field": "message" } }`.

## Patient (the application link)

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/apply/:token` | | Link details. `404` unknown link, `410` expired link |
| POST | `/apply/:token/verify-phone` | `{ "code": "123456" }` | `400` wrong code |
| POST | `/apply/:token/submit` | the application, see below | `201` with `{ status, offers }`. `403` phone not verified, `409` already submitted, `400` invalid fields |
| GET | `/apply/:token/offers` | | Status and offers |
| POST | `/apply/:token/accept` | `{ "offerId": 12 }` | Accept one offer |

Application body:

```json
{
  "firstName": "Jane",
  "lastName": "Tester",
  "guardianName": "",
  "dateOfBirth": "1985-04-12",
  "phone": "2125550199",
  "email": "jane.tester@example.com",
  "ssn": "123-45-6780",
  "annualIncome": 85000,
  "street": "10 Main St",
  "city": "New York",
  "state": "NY",
  "zip": "10011",
  "housingStatus": "rent",
  "treatmentCost": 5000,
  "requestedTerm": 24,
  "consentCreditCheck": true,
  "consentSms": true,
  "consentEsign": true
}
```

## Provider portal

| Method | Path | Body / query | Notes |
|--------|------|--------------|-------|
| GET | `/merchant/meta` | | Locations, staff, lenders and statuses |
| POST | `/merchant/links` | `{ firstName, lastName, phone, email, treatmentCost, staffId }` | `201` with `{ id, token, link, expiresAt }` |
| GET | `/merchant/applications` | `q, status, staffId, locationId, from, to, sort, order, page, pageSize` | `sort`: `id`, `createdAt`, `patient`, `amount`, `status`, `staff`, `location`. `order`: `asc` or `desc`. `from` and `to`: `YYYY-MM-DD` |
| GET | `/merchant/applications/:id` | | Full details: patient, routing decisions, offers, refunds |
| POST | `/merchant/applications/:id/refunds` | `{ "amount": 250.00, "reason": "..." }` | `201`. `409` if not funded |
| GET | `/merchant/dashboard` | `from, to, locationId` | Totals, per staff member, offer matrix, lenders |

## Other

| Method | Path | Notes |
|--------|------|-------|
| GET | `/health` | `{ "ok": true }` |
| POST | `/admin/reset` | Reloads the demo data |
