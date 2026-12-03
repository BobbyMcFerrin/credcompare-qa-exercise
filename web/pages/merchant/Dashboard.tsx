import { useEffect, useState } from 'react';
import { api, getMeta, type Meta } from '../../api';
import { ErrorBox, Loading } from '../../components/ui';
import { isoDay, money, percent } from '../../format';

interface DashboardData {
  totals: {
    linksSent: number;
    submitted: number;
    approved: number;
    accepted: number;
    fundedVolume: number;
    refundedVolume: number;
    swapApprovals: number;
    approvalRate: number;
    takeRate: number;
  };
  byStaff: {
    staffId: number;
    staffName: string;
    location: string;
    linksSent: number;
    submitted: number;
    approved: number;
    accepted: number;
    fundedVolume: number;
    approvalRate: number;
    takeRate: number;
  }[];
  offerMatrix: { aprBuckets: string[]; terms: number[]; counts: number[][] };
  lenders: {
    lenderId: number;
    lenderName: string;
    tierLabel: string;
    evaluated: number;
    approved: number;
    approvalRate: number;
    accepted: number;
    fundedVolume: number;
  }[];
}

const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export function Dashboard() {
  const [range, setRange] = useState('all');
  const [locationId, setLocationId] = useState('');
  const [meta, setMeta] = useState<Meta>();
  const [data, setData] = useState<DashboardData>();
  const [error, setError] = useState('');

  useEffect(() => {
    getMeta().then(setMeta);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (range !== 'all') {
      const today = new Date();
      params.set('from', isoDay(new Date(today.getTime() - (Number(range) - 1) * 86_400_000)));
      params.set('to', isoDay(today));
    }
    if (locationId) params.set('locationId', locationId);
    api<DashboardData>(`/merchant/dashboard?${params}`)
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, [range, locationId]);

  const maxCell = data ? Math.max(1, ...data.offerMatrix.counts.flat()) : 1;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Conversion dashboard</h1>
          <p className="muted">How applications convert, by staff member and by lender.</p>
        </div>
        <div className="toolbar">
          <select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <select aria-label="Location" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">All locations</option>
            {meta?.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorBox message={error} />}
      {!data ? (
        <Loading />
      ) : (
        <>
          <section className="kpis">
            <Kpi label="Links sent" value={data.totals.linksSent.toLocaleString('en-US')} />
            <Kpi label="Submitted" value={data.totals.submitted.toLocaleString('en-US')} />
            <Kpi label="Approval rate" value={percent(data.totals.approvalRate)} testId="kpi-approval-rate" />
            <Kpi label="Take-rate" value={percent(data.totals.takeRate)} testId="kpi-take-rate" />
            <Kpi label="Funded volume" value={money(data.totals.fundedVolume)} />
            <Kpi label="Refunded" value={money(data.totals.refundedVolume)} />
            <Kpi label="Swap approvals" value={data.totals.swapApprovals.toLocaleString('en-US')} />
          </section>

          <section className="card">
            <h2>By staff member</h2>
            <div className="table-wrap">
              <table className="table" data-testid="staff-table">
                <thead>
                  <tr>
                    <th>Staff member</th>
                    <th>Location</th>
                    <th className="num">Links sent</th>
                    <th className="num">Submitted</th>
                    <th className="num">Approved</th>
                    <th className="num">Accepted</th>
                    <th className="num">Approval rate</th>
                    <th className="num">Take-rate</th>
                    <th className="num">Funded volume</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byStaff.map((s) => (
                    <tr key={s.staffId}>
                      <td>{s.staffName}</td>
                      <td>{s.location}</td>
                      <td className="num">{s.linksSent}</td>
                      <td className="num">{s.submitted}</td>
                      <td className="num">{s.approved}</td>
                      <td className="num">{s.accepted}</td>
                      <td className="num">{percent(s.approvalRate)}</td>
                      <td className="num">{percent(s.takeRate)}</td>
                      <td className="num">{money(s.fundedVolume)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="footnote">
              <strong>Approval rate</strong> = approved ÷ submitted applications. <strong>Take-rate</strong> = accepted ÷
              approved applications. <strong>Swap approval</strong> = approved by a lender after an earlier lender
              declined.
            </p>
          </section>

          <div className="stack">
            <section className="card">
              <h2>Offer distribution</h2>
              <p className="muted small">Number of offers made, by APR and term.</p>
              <table className="table matrix">
                <thead>
                  <tr>
                    <th>APR</th>
                    {data.offerMatrix.terms.map((t) => (
                      <th key={t} className="num">
                        {t} mo
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.offerMatrix.aprBuckets.map((bucket, i) => (
                    <tr key={bucket}>
                      <th scope="row">{bucket}</th>
                      {data.offerMatrix.counts[i].map((n, j) => (
                        <td
                          key={j}
                          className="num heat"
                          style={{ ['--heat' as string]: n / maxCell }}
                        >
                          {n || ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="card">
              <h2>Lender performance</h2>
              <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Lender</th>
                    <th>Tier</th>
                    <th className="num">Evaluated</th>
                    <th className="num">Approved</th>
                    <th className="num">Approval</th>
                    <th className="num">Accepted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lenders.map((l) => (
                    <tr key={l.lenderId}>
                      <td>{l.lenderName}</td>
                      <td>{l.tierLabel}</td>
                      <td className="num">{l.evaluated}</td>
                      <td className="num">{l.approved}</td>
                      <td className="num">{percent(l.approvalRate)}</td>
                      <td className="num">{l.accepted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}

function Kpi({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="kpi" data-testid={testId}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
    </div>
  );
}
