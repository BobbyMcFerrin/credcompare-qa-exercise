# The Exercise

Welcome, and thank you for your time.

CredCompare Lite is about to go to production. The developers say it is ready, and the test suite is green.
For this exercise you are the QA engineer who decides whether that is true.

You may use any tool you like, including your AI assistant. Tell us when you use it, and check what it tells you.
We care more about how you think than about how much you finish. Please think out loud.

## 0. Set up (5 minutes)

```bash
npm install
npm run dev
npm test
```

Open http://localhost:5175. Read the **Product rules** in [README.md](README.md): they are the specification.

## 1. Explore and find bugs (about 25 minutes)

Test the product against the specification: the patient application, the offers, the provider portal,
the dashboard and the API. Use the browser, DevTools and your API client.

Write each bug you find in a new file, `BUGS.md`:

```markdown
### <Short title>
- Severity: Critical / High / Medium / Low, and why
- Where: page or API endpoint
- Steps to reproduce:
  1. ...
- Expected (quote the rule if there is one):
- Actual:
- Evidence: screenshot, request and response, etc.
```

## 2. Review the existing tests (about 10 minutes)

Look at `tests/` and `e2e/`. The suite is green, so what does that tell us?

- What would you keep, fix or delete?
- What important risks have no test at all?
- What would you change first, and why?

## 3. Automate (about 15 minutes)

Write at least one automated test (API test with Vitest, or browser test with Playwright) that **fails because
of a bug you found**, and would pass once the bug is fixed.

## 4. Wrap up (5 minutes)

If you joined tomorrow as the owner of quality for this product: what would you do in your first 30 days,
and how would you work with the developers on whether a release can go out?
