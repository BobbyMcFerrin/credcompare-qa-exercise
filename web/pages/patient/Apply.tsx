import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import type { ApplicationInput, FieldErrors } from '../../../shared/types';
import { validateApplication } from '../../../shared/validation';
import { api, ApiError } from '../../api';
import { ErrorBox, Field, Loading } from '../../components/ui';
import { dateTime, money } from '../../format';

const TERM_OPTIONS = [6, 12, 24, 36, 48];

interface LinkInfo {
  token: string;
  status: string;
  merchantName: string;
  firstName: string;
  lastName: string;
  phoneLast4: string;
  email: string;
  treatmentCost: number;
  expiresAt: string;
  phoneVerified: boolean;
}

type FormState = Omit<ApplicationInput, 'annualIncome' | 'treatmentCost' | 'requestedTerm'> & {
  annualIncome: string;
  treatmentCost: string;
  requestedTerm: string;
};

export function Apply() {
  const { token } = useParams();
  const [info, setInfo] = useState<LinkInfo>();
  const [loadError, setLoadError] = useState<{ status: number; message: string }>();
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    api<LinkInfo>(`/apply/${token}`)
      .then((d) => {
        setInfo(d);
        setVerified(d.phoneVerified);
      })
      .catch((e: ApiError) => setLoadError({ status: e.status, message: e.message }));
  }, [token]);

  if (loadError) {
    return (
      <main className="patient-main">
        <section className="card center">
          <h1>{loadError.status === 410 ? 'This link has expired' : 'Link not found'}</h1>
          <p className="muted">
            {loadError.status === 410
              ? 'Application links are valid for 30 days. Please ask your provider to send you a new link.'
              : 'Check that you opened the full link from your SMS, or ask your provider for a new one.'}
          </p>
        </section>
      </main>
    );
  }
  if (!info) return <Loading />;
  if (info.status !== 'link_sent') return <Navigate to={`/apply/${token}/offers`} replace />;

  return (
    <main className="patient-main">
      <div className="patient-intro">
        <h1>Hi {info.firstName}, let's find you a payment plan</h1>
        <p className="muted">
          {info.merchantName} invited you to apply for financing of {money(info.treatmentCost)}. Checking your offers
          takes about 3 minutes. This link is valid until {dateTime(info.expiresAt)}.
        </p>
      </div>
      <ol className="steps">
        <li className={verified ? 'done' : 'current'}>Verify your phone</li>
        <li className={verified ? 'current' : ''}>Your details</li>
        <li>Your offers</li>
      </ol>
      {verified ? <ApplicationForm info={info} /> : <VerifyPhone info={info} onVerified={() => setVerified(true)} />}
    </main>
  );
}

function VerifyPhone({ info, onVerified }: { info: LinkInfo; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api(`/apply/${info.token}/verify-phone`, { body: { code } });
      onVerified();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong');
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Verify your phone</h2>
      <p>
        To protect your identity, we sent a 6-digit code by SMS to the phone number ending in{' '}
        <strong>{info.phoneLast4}</strong>.
      </p>
      <p className="demo-note">Demo: the code is always 123456.</p>
      <Field label="Verification code" htmlFor="code" error={error}>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <div className="actions">
        <button className="btn" type="submit">
          Verify
        </button>
      </div>
    </form>
  );
}

function ApplicationForm({ info }: { info: LinkInfo }) {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>({
    firstName: info.firstName,
    lastName: info.lastName,
    guardianName: '',
    dateOfBirth: '',
    phone: '',
    email: info.email,
    ssn: '',
    annualIncome: '',
    street: '',
    city: '',
    state: '',
    zip: '',
    housingStatus: '' as FormState['housingStatus'],
    treatmentCost: String(info.treatmentCost),
    requestedTerm: '24',
    consentCreditCheck: false,
    consentSms: false,
    consentEsign: false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const check = (key: 'consentCreditCheck' | 'consentSms' | 'consentEsign') => (e: { target: { checked: boolean } }) =>
    setForm((f) => ({ ...f, [key]: e.target.checked }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input: ApplicationInput = {
      ...form,
      state: form.state.trim().toUpperCase(),
      annualIncome: Number(form.annualIncome),
      treatmentCost: Number(form.treatmentCost),
      requestedTerm: Number(form.requestedTerm),
    };
    const found = validateApplication(input);
    setErrors(found);
    setError('');
    if (Object.keys(found).length > 0) {
      setError('Please correct the highlighted fields.');
      return;
    }
    setBusy(true);
    try {
      await api(`/apply/${info.token}/submit`, { body: input });
      navigate(`/apply/${info.token}/offers`);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields as FieldErrors);
        setError(err.message);
      } else setError('Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h2>About you</h2>
      <div className="row">
        <Field label="First name" htmlFor="firstName" error={errors.firstName}>
          <input id="firstName" value={form.firstName} onChange={set('firstName')} />
        </Field>
        <Field label="Last name" htmlFor="lastName" error={errors.lastName}>
          <input id="lastName" value={form.lastName} onChange={set('lastName')} />
        </Field>
      </div>
      <div className="row">
        <Field label="Date of birth" htmlFor="dateOfBirth" error={errors.dateOfBirth}>
          <input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
        </Field>
        <Field
          label="Parent or guardian name (optional)"
          htmlFor="guardianName"
          error={errors.guardianName}
          hint="Required when the patient is under 18"
        >
          <input id="guardianName" value={form.guardianName} onChange={set('guardianName')} />
        </Field>
      </div>
      <div className="row">
        <Field label="Mobile phone" htmlFor="phone" error={errors.phone}>
          <input id="phone" type="tel" value={form.phone} onChange={set('phone')} placeholder="(212) 555-0123" />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <input id="email" type="email" value={form.email} onChange={set('email')} />
        </Field>
      </div>

      <h2>Identity and income</h2>
      <div className="row">
        <Field label="Social Security number" htmlFor="ssn" error={errors.ssn} hint="Format: 123-45-6789">
          <input id="ssn" value={form.ssn} onChange={set('ssn')} autoComplete="off" />
        </Field>
        <Field label="Annual income ($)" htmlFor="annualIncome" error={errors.annualIncome}>
          <input id="annualIncome" type="number" min="0" value={form.annualIncome} onChange={set('annualIncome')} />
        </Field>
        <Field label="Housing" htmlFor="housingStatus" error={errors.housingStatus}>
          <select id="housingStatus" value={form.housingStatus} onChange={set('housingStatus')}>
            <option value="">Choose…</option>
            <option value="rent">Rent</option>
            <option value="own">Own</option>
            <option value="other">Other</option>
          </select>
        </Field>
      </div>

      <h2>Home address</h2>
      <Field label="Street address" htmlFor="street" error={errors.street}>
        <input id="street" value={form.street} onChange={set('street')} />
      </Field>
      <div className="row">
        <Field label="City" htmlFor="city" error={errors.city}>
          <input id="city" value={form.city} onChange={set('city')} />
        </Field>
        <Field label="State" htmlFor="state" error={errors.state}>
          <input id="state" maxLength={2} value={form.state} onChange={set('state')} placeholder="NY" />
        </Field>
        <Field label="ZIP code" htmlFor="zip" error={errors.zip}>
          <input id="zip" inputMode="numeric" maxLength={5} value={form.zip} onChange={set('zip')} />
        </Field>
      </div>

      <h2>Your treatment</h2>
      <div className="row">
        <Field label="Cost of treatment ($)" htmlFor="treatmentCost" error={errors.treatmentCost}>
          <input id="treatmentCost" type="number" value={form.treatmentCost} onChange={set('treatmentCost')} />
        </Field>
        <Field label="Preferred term" htmlFor="requestedTerm" error={errors.requestedTerm}>
          <select id="requestedTerm" value={form.requestedTerm} onChange={set('requestedTerm')}>
            {TERM_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t} months
              </option>
            ))}
          </select>
        </Field>
      </div>

      <h2>Consents</h2>
      <div className="consents">
        <label>
          <input type="checkbox" checked={form.consentCreditCheck} onChange={check('consentCreditCheck')} />
          I authorize CredCompare and its lenders to obtain my consumer credit report (FCRA).
        </label>
        {errors.consentCreditCheck && <div className="error">{errors.consentCreditCheck}</div>}
        <label>
          <input type="checkbox" checked={form.consentSms} onChange={check('consentSms')} />I agree to receive SMS
          messages about my application.
        </label>
        {errors.consentSms && <div className="error">{errors.consentSms}</div>}
        <label>
          <input type="checkbox" checked={form.consentEsign} onChange={check('consentEsign')} />I agree to sign
          documents electronically.
        </label>
        {errors.consentEsign && <div className="error">{errors.consentEsign}</div>}
      </div>

      {error && <ErrorBox message={error} />}
      <div className="actions">
        <button className="btn btn-large" type="submit" disabled={busy}>
          {busy ? 'Checking lenders…' : 'See my offers'}
        </button>
      </div>
    </form>
  );
}
