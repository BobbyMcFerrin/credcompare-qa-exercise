import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, getMeta, type Meta } from '../../api';
import { ErrorBox, Loading, StatusPill } from '../../components/ui';
import { apr, dateTime, money } from '../../format';

interface ListItem {
  id: number;
  createdAt: string;
  patientName: string;
  amount: number;
  status: string;
  staffName: string;
  locationName: string;
  lenderName: string | null;
  apr: number | null;
  termMonths: number | null;
}

interface ListResponse {
  items: ListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const COLUMNS: { key: string; label: string; sortable: boolean; num?: boolean }[] = [
  { key: 'id', label: 'ID', sortable: true },
  { key: 'createdAt', label: 'Created', sortable: true },
  { key: 'patient', label: 'Patient', sortable: true },
  { key: 'staff', label: 'Staff member', sortable: true },
  { key: 'location', label: 'Location', sortable: true },
  { key: 'amount', label: 'Amount', sortable: true, num: true },
  { key: 'status', label: 'Status', sortable: true },
  { key: 'lender', label: 'Lender', sortable: false },
  { key: 'apr', label: 'APR', sortable: false, num: true },
  { key: 'term', label: 'Term', sortable: false, num: true },
];

const FILTER_KEYS = ['q', 'status', 'staffId', 'locationId', 'from', 'to'];

export function Applications() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [meta, setMeta] = useState<Meta>();
  const [data, setData] = useState<ListResponse>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('q') ?? '');

  const sort = params.get('sort') ?? 'createdAt';
  const order = params.get('order') ?? 'desc';
  const page = Number(params.get('page') ?? '1');
  const pageSize = params.get('pageSize') ?? '25';

  useEffect(() => {
    getMeta().then(setMeta);
  }, []);

  useEffect(() => {
    api<ListResponse>(`/merchant/applications?${params}`)
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, [params]);

  // Search as the user types, after a short pause.
  useEffect(() => {
    const handle = setTimeout(() => {
      if ((params.get('q') ?? '') !== search) update({ q: search });
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function update(changes: Record<string, string>, resetPage = true) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (resetPage) next.delete('page');
    setParams(next);
  }

  function toggleSort(key: string) {
    if (sort === key) update({ order: order === 'asc' ? 'desc' : 'asc' });
    else update({ sort: key, order: key === 'createdAt' || key === 'amount' ? 'desc' : 'asc' });
  }

  function clearFilters() {
    setSearch('');
    const next = new URLSearchParams(params);
    for (const key of [...FILTER_KEYS, 'page']) next.delete(key);
    setParams(next);
  }

  const first = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const last = data ? Math.min(data.page * data.pageSize, data.total) : 0;
  const hasFilters = FILTER_KEYS.some((k) => params.get(k));

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Applications</h1>
          <p className="muted">Every application link sent from your locations.</p>
        </div>
      </div>

      <section className="filters card" aria-label="Filters">
        <input
          type="search"
          placeholder="Search by patient name, email or ID"
          aria-label="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Status" value={params.get('status') ?? ''} onChange={(e) => update({ status: e.target.value })}>
          <option value="">All statuses</option>
          {meta?.statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select aria-label="Staff member" value={params.get('staffId') ?? ''} onChange={(e) => update({ staffId: e.target.value })}>
          <option value="">All staff</option>
          {meta?.staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Location"
          value={params.get('locationId') ?? ''}
          onChange={(e) => update({ locationId: e.target.value })}
        >
          <option value="">All locations</option>
          {meta?.locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <label className="date-filter">
          From
          <input type="date" value={params.get('from') ?? ''} onChange={(e) => update({ from: e.target.value })} />
        </label>
        <label className="date-filter">
          To
          <input type="date" value={params.get('to') ?? ''} onChange={(e) => update({ to: e.target.value })} />
        </label>
        {hasFilters && (
          <button className="btn btn-link" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </section>

      {error && <ErrorBox message={error} />}

      <section className="card no-pad">
        <div className="table-wrap">
          <table className="table table-hover" data-testid="applications-table">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} className={c.num ? 'num' : undefined}>
                    {c.sortable ? (
                      <button className="sort" onClick={() => toggleSort(c.key)}>
                        {c.label}
                        {sort === c.key && <span aria-hidden>{order === 'asc' ? ' ▲' : ' ▼'}</span>}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.items.map((a) => (
                <tr key={a.id} onClick={() => navigate(`/merchant/applications/${a.id}`)}>
                  <td>#{a.id}</td>
                  <td className="nowrap">{dateTime(a.createdAt)}</td>
                  <td>{a.patientName}</td>
                  <td>{a.staffName}</td>
                  <td className="nowrap">{a.locationName}</td>
                  <td className="num">{money(a.amount)}</td>
                  <td>
                    <StatusPill status={a.status} />
                  </td>
                  <td>{a.lenderName ?? '—'}</td>
                  <td className="num">{apr(a.apr)}</td>
                  <td className="num">{a.termMonths ? `${a.termMonths} mo` : '—'}</td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="empty">
                    No applications match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!data && !error && <Loading />}

        {data && (
          <div className="pager">
            <span className="muted" data-testid="pager-summary">
              Showing {first}–{last} of {data.total.toLocaleString('en-US')}
            </span>
            <label className="page-size">
              Rows per page
              <select value={pageSize} onChange={(e) => update({ pageSize: e.target.value })}>
                {['10', '25', '50', '100'].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <div className="pager-buttons">
              <button className="btn btn-small" disabled={page <= 1} onClick={() => update({ page: '1' }, false)}>
                « First
              </button>
              <button
                className="btn btn-small"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) }, false)}
              >
                ‹ Prev
              </button>
              <span data-testid="pager-position">
                Page {data.page} of {data.totalPages}
              </span>
              <button
                className="btn btn-small"
                disabled={page >= data.totalPages}
                onClick={() => update({ page: String(page + 1) }, false)}
              >
                Next ›
              </button>
              <button
                className="btn btn-small"
                disabled={page >= data.totalPages}
                onClick={() => update({ page: String(data.totalPages) }, false)}
              >
                Last »
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
