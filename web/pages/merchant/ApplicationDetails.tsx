import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import type { Decision, Offer } from '../../../shared/types';
import { maskSsn } from '../../../shared/validation';
import { api, ApiError } from '../../api';
import { ErrorBox, Loading, StatusPill } from '../../components/ui';
import { apr, date, dateTime, money, phone } from '../../format';

interface Details {
  id: number;
  token: string;
  link: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  submittedAt: string | null;
  acceptedAt: string | null;
  staff: { id: number; name: string };
  location: { id: number; name: string };
  patient: {
    firstName: string;
    lastName: string;
    guardianName: string | null;
    dateOfBirth: string | null;
    phone: string;
    email: string;
    ssn: string | null;
    annualIncome: number | null;
    street: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    housingStatus: string | null;
  };
  amount: number;
  requestedTerm: number | null;
  creditScore: number | null;
  fundedAmount: number | null;
  decisions: Decision[];
  offers: Offer[];
  refunds: { id: number; amount: number; reason: string; createdAt: string }[];
  refundedTotal: number;
  refundableAmount: number;
}

const TIERS: Record<number, string> = { 1: 'Prime', 2: 'Near-prime', 3: 'Subprime' };
const HOUSING: Record<string, string> = { rent: 'Rent', own: 'Own', other: 'Other' };

export function ApplicationDetails() {
  const { id } = useParams();
  const [data, setData] = useState<Details>();
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<Details>(`/merchant/applications/${id}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(load, [load]);

  if (error) {
    return (
      <main className="page">
        <ErrorBox message={error} />
        <Link to="/merchant/applications">← Back to applications</Link>
      </main>
    );
  }
  if (!data) return <Loading />;

  const p = data.patient;
  const submitted = !!data.submittedAt;
  const fullLink = `${window.location.origin}${data.link}`;

  return (
    <main className="page">
      <Link to="/merchant/applications" className="back">
        ← Back to applications
      </Link>
      <div className="page-head">
        <div>
          <h1>
            {p.firstName} {p.lastName} <span className="muted id">#{data.id}</span>
          </h1>
          <p className="muted">
            {data.location.name} · sent by {data.staff.name} · {dateTime(data.createdAt)}
          </p>
        </div>
        <StatusPill status={data.status} />
      </div>

      <div className="two-col">
        <section className="card">
          <h2>Patient</h2>
          <dl className="details">
            <dt>Name</dt>
            <dd>
              {p.firstName} {p.lastName}
            </dd>
            {p.guardianName && (
              <>
                <dt>Parent or guardian</dt>
                <dd>{p.guardianName}</dd>
              </>
            )}
            <dt>Date of birth</dt>
            <dd>{p.dateOfBirth ? date(`${p.dateOfBirth}T12:00:00Z`) : '—'}</dd>
            <dt>Phone</dt>
            <dd>{phone(p.phone)}</dd>
            <dt>Email</dt>
            <dd>{p.email}</dd>
            <dt>SSN</dt>
            <dd data-testid="patient-ssn">{p.ssn ? maskSsn(p.ssn) : '—'}</dd>
            <dt>Annual income</dt>
            <dd>{p.annualIncome != null ? money(p.annualIncome) : '—'}</dd>
            <dt>Address</dt>
            <dd>{p.street ? `${p.street}, ${p.city}, ${p.state} ${p.zip}` : '—'}</dd>
            <dt>Housing</dt>
            <dd>{p.housingStatus ? HOUSING[p.housingStatus] : '—'}</dd>
          </dl>
        </section>

        <section className="card">
          <h2>Application</h2>
          <dl className="details">
            <dt>Treatment cost</dt>
            <dd>{money(data.amount)}</dd>
            <dt>Requested term</dt>
            <dd>{data.requestedTerm ? `${data.requestedTerm} months` : '—'}</dd>
            <dt>Credit score</dt>
            <dd>{data.creditScore ?? '—'}</dd>
            <dt>Link created</dt>
            <dd>{dateTime(data.createdAt)}</dd>
            <dt>Link expires</dt>
            <dd>{dateTime(data.expiresAt)}</dd>
            <dt>Submitted</dt>
            <dd>{dateTime(data.submittedAt)}</dd>
            <dt>Accepted</dt>
            <dd>{dateTime(data.acceptedAt)}</dd>
            <dt>Patient link</dt>
            <dd>
              <a href={data.link} target="_blank" rel="noreferrer" className="mono small">
                {fullLink}
              </a>
            </dd>
          </dl>
        </section>
      </div>

      {submitted && (
        <section className="card">
          <h2>Lender routing</h2>
          <p className="muted small">The order in which lenders reviewed this application, and why they declined.</p>
          <table className="table" data-testid="routing-table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Lender</th>
                <th>Tier</th>
                <th>Decision</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.decisions.map((d) => (
                <tr key={d.step}>
                  <td>{d.step}</td>
                  <td>{d.lenderName}</td>
                  <td>{TIERS[d.tier] ?? d.tier}</td>
                  <td>{d.approved ? <span className="ok">Approved</span> : <span className="bad">Declined</span>}</td>
                  <td className="small">{d.reasons.join('; ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {data.offers.length > 0 && (
        <section className="card">
          <h2>Offers</h2>
          <table className="table" data-testid="offers-table">
            <thead>
              <tr>
                <th>Lender</th>
                <th className="num">APR</th>
                <th className="num">Term</th>
                <th className="num">Monthly payment</th>
                <th className="num">Total repayment</th>
                <th>Swap</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.offers.map((o) => (
                <tr key={o.id}>
                  <td>{o.lenderName}</td>
                  <td className="num">{apr(o.apr)}</td>
                  <td className="num">{o.termMonths} mo</td>
                  <td className="num">{money(o.monthlyPayment)}</td>
                  <td className="num">{money(o.totalRepayment)}</td>
                  <td>{o.swap ? 'Yes' : 'No'}</td>
                  <td>{o.accepted && <span className="pill pill-accepted">Accepted</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {data.fundedAmount != null && <Refunds data={data} onChange={load} />}
    </main>
  );
}

function Refunds({ data, onChange }: { data: Details; onChange: () => void }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/merchant/applications/${data.id}/refunds`, { body: { amount: Number(amount), reason } });
      setAmount('');
      setReason('');
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Refunds</h2>
      <div className="kpis compact">
        <div className="kpi">
          <div className="kpi-label">Funded</div>
          <div className="kpi-value">{money(data.fundedAmount ?? 0)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Refunded</div>
          <div className="kpi-value" data-testid="refunded-total">
            {money(data.refundedTotal)}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Refundable</div>
          <div className="kpi-value">{money(data.refundableAmount)}</div>
        </div>
      </div>

      {data.refunds.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Reason</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.refunds.map((r) => (
              <tr key={r.id}>
                <td>{dateTime(r.createdAt)}</td>
                <td>{r.reason}</td>
                <td className="num">{money(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data.status === 'accepted' && (
        <form className="refund-form" onSubmit={submit}>
          <h3>Issue a refund</h3>
          <div className="row">
            <div className="field">
              <label htmlFor="refund-amount">Amount ($)</label>
              <input
                id="refund-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="field grow">
              <label htmlFor="refund-reason">Reason</label>
              <input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <button className="btn" disabled={busy}>
              {busy ? 'Refunding…' : 'Refund'}
            </button>
          </div>
          {error && <ErrorBox message={error} />}
        </form>
      )}
    </section>
  );
}
