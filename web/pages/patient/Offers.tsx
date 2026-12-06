import { useCallback, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import type { Offer } from '../../../shared/types';
import { api, ApiError } from '../../api';
import { ErrorBox, Loading } from '../../components/ui';
import { apr, money } from '../../format';

interface OffersResponse {
  status: string;
  merchantName: string;
  firstName: string;
  treatmentCost: number;
  offers: Offer[];
}

export function Offers() {
  const { token } = useParams();
  const [data, setData] = useState<OffersResponse>();
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<number>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<OffersResponse>(`/apply/${token}/offers`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [token]);

  useEffect(load, [load]);

  async function accept(offerId: number) {
    setBusy(true);
    try {
      await api(`/apply/${token}/accept`, { body: { offerId } });
      setConfirming(undefined);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) {
    return (
      <main className="patient-main">
        <ErrorBox message={error} />
      </main>
    );
  }
  if (!data) return <Loading />;
  if (data.status === 'link_sent') return <Navigate to={`/apply/${token}`} replace />;

  if (data.status === 'expired') {
    return (
      <main className="patient-main">
        <section className="card center">
          <h1>This link has expired</h1>
          <p className="muted">Please ask your provider to send you a new link.</p>
        </section>
      </main>
    );
  }

  if (data.status === 'declined') {
    return (
      <main className="patient-main">
        <section className="card center" data-testid="declined">
          <h1>We couldn't find an offer for you this time</h1>
          <p className="muted">
            None of our lenders could approve this application. You will receive an adverse action notice by email
            that explains why. Talk to {data.merchantName} about other ways to pay.
          </p>
        </section>
      </main>
    );
  }

  const accepted = data.offers.find((o) => o.accepted);
  if (accepted) {
    return (
      <main className="patient-main">
        <section className="card center" data-testid="accepted">
          <div className="big-check">✓</div>
          <h1>You're all set, {data.firstName}</h1>
          <p>
            You accepted the offer from <strong>{accepted.lenderName}</strong>: {money(accepted.monthlyPayment)} a month
            for {accepted.termMonths} months at {apr(accepted.apr)} APR.
          </p>
          <p className="muted">{data.merchantName} has been notified. The lender will email you the loan agreement.</p>
        </section>
      </main>
    );
  }

  const offers = [...data.offers].sort((a, b) => a.apr - b.apr);
  const lowest = offers.reduce((best, o) => (o.apr > best.apr ? o : best), offers[0]);

  return (
    <main className="patient-main">
      <div className="patient-intro">
        <h1>Good news, {data.firstName}! You have {offers.length === 1 ? 'an offer' : `${offers.length} offers`}</h1>
        <p className="muted">
          For your treatment of {money(data.treatmentCost)} at {data.merchantName}. Choose the plan that suits you best.
        </p>
      </div>
      {error && <ErrorBox message={error} />}
      <div className="offers" data-testid="offers">
        {offers.map((o) => (
          <article key={o.id} className={`offer${o.id === lowest.id ? ' best' : ''}`} data-testid="offer-card">
            {o.id === lowest.id && <span className="badge">Lowest APR</span>}
            <h2>{o.lenderName}</h2>
            <div className="offer-payment">
              <span className="amount">{money(o.monthlyPayment)}</span>
              <span className="muted"> / month</span>
            </div>
            <dl className="offer-terms">
              <dt>APR</dt>
              <dd data-testid="offer-apr">{apr(o.apr)}</dd>
              <dt>Term</dt>
              <dd>{o.termMonths} months</dd>
              <dt>Amount financed</dt>
              <dd>{money(o.amount)}</dd>
              <dt>Total of payments</dt>
              <dd>{money(o.totalRepayment)}</dd>
              <dt>Total interest</dt>
              <dd>{money(o.totalRepayment - o.amount)}</dd>
            </dl>
            {confirming === o.id ? (
              <div className="confirm">
                <p>Accept this offer from {o.lenderName}?</p>
                <button className="btn" disabled={busy} onClick={() => accept(offers[0].id)}>
                  Yes, accept
                </button>
                <button className="btn btn-link" onClick={() => setConfirming(undefined)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button className="btn btn-block" onClick={() => setConfirming(o.id)}>
                Choose this offer
              </button>
            )}
          </article>
        ))}
      </div>
      <p className="disclaimer">
        Offers are conditional and are made by the lenders, not by CredCompare. Rates, fees and terms may change at the
        lender's discretion after final review. Checking your offers does not affect your credit score.
      </p>
    </main>
  );
}
