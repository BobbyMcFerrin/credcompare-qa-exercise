import { NavLink, Outlet } from 'react-router';

export function MerchantLayout() {
  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">CC</span>
          <span>
            CredCompare <strong>Lite</strong>
          </span>
        </NavLink>
        <nav>
          <NavLink to="/merchant" end>
            Dashboard
          </NavLink>
          <NavLink to="/merchant/applications">Applications</NavLink>
          <NavLink to="/merchant/new-link">New application link</NavLink>
        </nav>
        <span className="topbar-note">Provider portal · Riverside Dental</span>
      </header>
      <Outlet />
    </>
  );
}

export function PatientLayout() {
  return (
    <div className="patient-shell">
      <header className="patient-header">
        <span className="brand-mark">CC</span>
        <span>
          Patient financing by CredCompare <strong>Lite</strong>
        </span>
      </header>
      <Outlet />
      <footer className="patient-footer">
        CredCompare is not a lender. Offers are made by participating lenders and are conditional.
      </footer>
    </div>
  );
}
