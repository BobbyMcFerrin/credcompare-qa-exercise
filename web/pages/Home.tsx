import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';

export function Home() {
  const [resetState, setResetState] = useState<'idle' | 'busy' | 'done'>('idle');

  async function reset() {
    setResetState('busy');
    await api('/admin/reset', { method: 'POST' });
    setResetState('done');
  }

  return (
    <main className="page">
      <section className="hero">
        <h1>Patient financing, compared across lenders</h1>
        <p>
          A clinic sends the patient a secure application link. CredCompare routes the application to a network of
          lenders, prime first, and the patient chooses one of the conditional offers.
        </p>
      </section>

      <div className="card-grid">
        <Link to="/merchant" className="card card-link">
          <h2>Provider portal</h2>
          <p>Conversion dashboard, the applications list, application details and refunds.</p>
          <span className="card-cta">Open the dashboard →</span>
        </Link>
        <Link to="/merchant/new-link" className="card card-link">
          <h2>Start an application</h2>
          <p>Create an application link for a patient, then open it to apply as the patient.</p>
          <span className="card-cta">Create a link →</span>
        </Link>
      </div>

      <section className="card">
        <h2>Demo data</h2>
        <p className="muted">
          The server keeps its data in memory and loads the same demo data set every time it starts. You can also
          reload it here, which removes anything you created.
        </p>
        <button className="btn btn-secondary" onClick={reset} disabled={resetState === 'busy'}>
          {resetState === 'busy' ? 'Resetting…' : 'Reset demo data'}
        </button>
        {resetState === 'done' && <span className="muted inline-note">Demo data reloaded.</span>}
      </section>
    </main>
  );
}
