import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, ApiError, getMeta, type Meta } from '../../api';
import { ErrorBox, Field } from '../../components/ui';
import { dateTime } from '../../format';

interface Created {
  id: number;
  token: string;
  link: string;
  expiresAt: string;
}

const EMPTY = { firstName: '', lastName: '', phone: '', email: '', treatmentCost: '', staffId: '' };

export function NewLink() {
  const [meta, setMeta] = useState<Meta>();
  const [form, setForm] = useState(EMPTY);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Created>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getMeta().then(setMeta);
  }, []);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFields({});
    try {
      const res = await api<Created>('/merchant/links', {
        body: { ...form, treatmentCost: Number(form.treatmentCost), staffId: Number(form.staffId) },
      });
      setCreated(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields);
      } else setError('Something went wrong');
    }
  }

  if (created) {
    const url = `${window.location.origin}${created.link}`;
    return (
      <main className="page narrow">
        <section className="card">
          <h1>Application link created</h1>
          <p>
            In production the patient receives this link by SMS. It is valid for 30 days, until{' '}
            <strong>{dateTime(created.expiresAt)}</strong>.
          </p>
          <div className="link-box">
            <code data-testid="patient-link">{url}</code>
            <button
              className="btn btn-small btn-secondary"
              onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="actions">
            <a className="btn" href={created.link} target="_blank" rel="noreferrer">
              Open the patient view
            </a>
            <Link className="btn btn-secondary" to={`/merchant/applications/${created.id}`}>
              View application #{created.id}
            </Link>
            <button
              className="btn btn-link"
              onClick={() => {
                setCreated(undefined);
                setForm(EMPTY);
                setCopied(false);
              }}
            >
              Create another link
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page narrow">
      <h1>New application link</h1>
      <p className="muted">Send a patient a secure link to apply for financing.</p>
      <form className="card form" onSubmit={submit} noValidate>
        <div className="row">
          <Field label="Patient first name" htmlFor="firstName" error={fields.firstName}>
            <input id="firstName" value={form.firstName} onChange={set('firstName')} />
          </Field>
          <Field label="Patient last name" htmlFor="lastName" error={fields.lastName}>
            <input id="lastName" value={form.lastName} onChange={set('lastName')} />
          </Field>
        </div>
        <div className="row">
          <Field label="Mobile phone" htmlFor="phone" error={fields.phone} hint="The link is sent to this number">
            <input id="phone" type="tel" placeholder="(212) 555-0123" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="Email" htmlFor="email" error={fields.email}>
            <input id="email" type="email" value={form.email} onChange={set('email')} />
          </Field>
        </div>
        <div className="row">
          <Field label="Treatment cost ($)" htmlFor="treatmentCost" error={fields.treatmentCost}>
            <input id="treatmentCost" type="number" min="0" value={form.treatmentCost} onChange={set('treatmentCost')} />
          </Field>
          <Field label="Sent by" htmlFor="staffId" error={fields.staffId}>
            <select id="staffId" value={form.staffId} onChange={set('staffId')}>
              <option value="">Choose a staff member</option>
              {meta?.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {meta.locations.find((l) => l.id === s.locationId)?.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {error && <ErrorBox message={error} />}
        <div className="actions">
          <button className="btn" type="submit">
            Create link
          </button>
        </div>
      </form>
    </main>
  );
}
