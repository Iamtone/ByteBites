import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useTitle } from '../lib/useTitle.js';

function useNext(fallback) {
  const [params] = useSearchParams();
  const next = params.get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

export function CustomerLogin() {
  const auth = useAuth();
  const navigate = useNavigate();
  const next = useNext('/account');
  useTitle('Customer login');
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (auth.role === 'customer') return <Navigate to={next} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/login', { method: 'POST', body: form });
      auth.setSession({ loading: false, ...data });
      navigate(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page page--narrow">
      <div className="card">
        <p className="eyebrow">Customer login</p>
        <h1>Welcome back</h1>
        <form onSubmit={submit} className="form">
          <label>
            Email or customer ID
            <input value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} placeholder="you@email.com or CT-12345" autoComplete="username" required />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required />
          </label>
          {error && <div className="alert" role="alert">{error}</div>}
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <p className="muted small">
          New here? <Link to={`/register${next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link> to get your customer ID.
        </p>
        <p className="muted small">Are you Candi? <Link to="/staff/login">Staff login</Link></p>
      </div>
    </div>
  );
}

export function Register() {
  const auth = useAuth();
  const navigate = useNavigate();
  const next = useNext('/account');
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  useTitle('Create an account');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/register', { method: 'POST', body: form });
      auth.setSession({ loading: false, ...data });
      setCreated(data.customer);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="page page--narrow">
        <div className="card center">
          <p className="eyebrow">You're all set, {created.firstName}</p>
          <h1>Your customer ID</h1>
          <div className="idbadge">{created.customerCode}</div>
          <p>
            Keep this ID handy. Use it whenever you book with Candi so she can see your history and past designs straight away.
            You can always find it on your account page.
          </p>
          <button className="btn btn--primary" onClick={() => navigate(next === '/account' ? '/book' : next)}>Book an appointment</button>
          <p><Link to="/account">Go to my account</Link></p>
        </div>
      </div>
    );
  }

  return (
    <div className="page page--narrow">
      <div className="card">
        <p className="eyebrow">Create a customer account</p>
        <h1>Get your customer ID</h1>
        <p className="muted">Your account gives you a customer ID for quick booking and a place to see all your appointments.</p>
        <form onSubmit={submit} className="form">
          <div className="row2">
            <label>First name<input value={form.firstName} onChange={set('firstName')} autoComplete="given-name" required /></label>
            <label>Last name<input value={form.lastName} onChange={set('lastName')} autoComplete="family-name" required /></label>
          </div>
          <label>Email<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></label>
          <label>Phone (optional)<input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></label>
          <label>Password<input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={8} required /><span className="hint">At least 8 characters</span></label>
          {error && <div className="alert" role="alert">{error}</div>}
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>
        <p className="muted small">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
    </div>
  );
}

export function StaffLogin() {
  const auth = useAuth();
  const navigate = useNavigate();
  const next = useNext('/staff');
  useTitle('Staff login');
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/staff/login', { method: 'POST', body: form });
      auth.setSession({ loading: false, ...data });
      navigate(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page page--narrow">
      <div className="card card--staff">
        <p className="eyebrow">Staff only</p>
        <h1>Candi's studio login</h1>
        <form onSubmit={submit} className="form">
          <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="username" required /></label>
          <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required /></label>
          {error && <div className="alert" role="alert">{error}</div>}
          <button className="btn btn--mustard" disabled={busy}>{busy ? 'Logging in…' : 'Log in to dashboard'}</button>
        </form>
        <p className="muted small">Customer? <Link to="/login">Customer login is here</Link></p>
      </div>
    </div>
  );
}
