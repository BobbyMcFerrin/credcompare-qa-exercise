import { Route, Routes } from 'react-router';
import { MerchantLayout, PatientLayout } from './components/Layout';
import { Home } from './pages/Home';
import { ApplicationDetails } from './pages/merchant/ApplicationDetails';
import { Applications } from './pages/merchant/Applications';
import { Dashboard } from './pages/merchant/Dashboard';
import { NewLink } from './pages/merchant/NewLink';
import { Apply } from './pages/patient/Apply';
import { Offers } from './pages/patient/Offers';

export function App() {
  return (
    <Routes>
      <Route element={<MerchantLayout />}>
        <Route index element={<Home />} />
        <Route path="merchant" element={<Dashboard />} />
        <Route path="merchant/applications" element={<Applications />} />
        <Route path="merchant/applications/:id" element={<ApplicationDetails />} />
        <Route path="merchant/new-link" element={<NewLink />} />
      </Route>
      <Route element={<PatientLayout />}>
        <Route path="apply/:token" element={<Apply />} />
        <Route path="apply/:token/offers" element={<Offers />} />
      </Route>
      <Route
        path="*"
        element={
          <main className="page narrow">
            <h1>Page not found</h1>
            <a href="/">Back to the home page</a>
          </main>
        }
      />
    </Routes>
  );
}
