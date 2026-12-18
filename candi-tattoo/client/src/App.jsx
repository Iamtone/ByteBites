import { Suspense, lazy, useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import Home from './pages/Home.jsx';
const Book = lazy(() => import('./pages/Book.jsx'));
import { CustomerLogin, Register, StaffLogin } from './pages/Auth.jsx';
const Account = lazy(() => import('./pages/Account.jsx'));
import StaffDashboard from './pages/StaffDashboard.jsx';
const StaffBooking = lazy(() => import('./pages/StaffBooking.jsx'));
import StaffCustomer from './pages/StaffCustomer.jsx';

function Nav() {
  const auth = useAuth();
  const navigate = useNavigate();
  const out = async () => {
    await auth.logout();
    navigate('/');
  };
  return (
    <header className="nav">
      <Link to="/" className="brand">
        <span className="brand__mark">C</span>
        <span>Candi<span className="brand__sub"> Tattoo</span></span>
      </Link>
      <nav className="nav__links">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/book">Book</NavLink>
        {auth.role === 'customer' && <NavLink to="/account">My account</NavLink>}
        {auth.role === 'staff' && <NavLink to="/staff">Dashboard</NavLink>}
        {auth.role ? (
          <button className="linklike" onClick={out}>Log out</button>
        ) : (
          <NavLink to="/login">Log in</NavLink>
        )}
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div>
        <strong>Candi Tattoo</strong>
        <div className="muted">Custom work · Fine line · Botanical · Flash</div>
      </div>
      <div className="muted">Tuesday to Saturday, 11am to 7pm · By appointment</div>
      <div>
        <Link to="/staff/login" className="muted">Staff login</Link>
      </div>
    </footer>
  );
}

function RequireRole({ role, children }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.loading) return <div className="page"><p className="muted">Loading…</p></div>;
  if (auth.role !== role) {
    const to = role === 'staff' ? '/staff/login' : '/login';
    return <Navigate to={`${to}?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return children;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <a href="#main" className="skip">Skip to content</a>
      <Nav />
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<div className="page"><p className="muted">Loading…</p></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/book" element={<Book />} />
          <Route path="/login" element={<CustomerLogin />} />
          <Route path="/register" element={<Register />} />
          <Route path="/staff/login" element={<StaffLogin />} />
          <Route path="/account" element={<RequireRole role="customer"><Account /></RequireRole>} />
          <Route path="/staff" element={<RequireRole role="staff"><StaffDashboard /></RequireRole>} />
          <Route path="/staff/bookings/:id" element={<RequireRole role="staff"><StaffBooking /></RequireRole>} />
          <Route path="/staff/customers/:code" element={<RequireRole role="staff"><StaffCustomer /></RequireRole>} />
          <Route path="*" element={<div className="page"><h1>Page not found</h1><Link to="/">Go home</Link></div>} />
        </Routes>
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
