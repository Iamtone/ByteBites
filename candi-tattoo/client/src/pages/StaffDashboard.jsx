import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatDate, formatTime, STATUS_LABELS } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import PasswordForm from '../components/PasswordForm.jsx';
import { useTitle } from '../lib/useTitle.js';

const FILTERS = [
  { key: 'pending', label: 'Needs review', params: 'status=pending' },
  { key: 'today', label: 'Today', params: 'when=today' },
  { key: 'upcoming', label: 'Upcoming confirmed', params: 'status=confirmed&when=upcoming' },
  { key: 'all', label: 'All bookings', params: '' },
];

export default function StaffDashboard() {
  const { staff, setSession } = useAuth();
  const [nameInput, setNameInput] = useState('');
  const [nameMsg, setNameMsg] = useState('');
  useEffect(() => {
    if (staff?.name) setNameInput(staff.name);
  }, [staff?.name]);
  const saveName = async (e) => {
    e.preventDefault();
    setNameMsg('');
    try {
      const r = await api('/staff/me', { method: 'PATCH', body: { name: nameInput } });
      setSession((s) => ({ ...s, staff: r.staff }));
      setNameMsg('Name saved.');
    } catch (err) {
      setNameMsg(err.message);
    }
  };
  const navigate = useNavigate();
  useTitle('Studio dashboard');
  const [tab, setTab] = useState('bookings');
  const [filter, setFilter] = useState('pending');
  const [q, setQ] = useState('');
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState(null);
  const [customers, setCustomers] = useState(null);
  const [lookup, setLookup] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/staff/stats').then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'bookings') return;
    const f = FILTERS.find((x) => x.key === filter);
    const t = setTimeout(() => {
      api(`/staff/bookings?${f.params}&q=${encodeURIComponent(q)}`).then((r) => setBookings(r.bookings)).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [tab, filter, q]);

  useEffect(() => {
    if (tab !== 'customers') return;
    const t = setTimeout(() => {
      api(`/staff/customers?q=${encodeURIComponent(q)}`).then((r) => setCustomers(r.customers)).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [tab, q]);

  const goToId = (e) => {
    e.preventDefault();
    if (lookup.trim()) navigate(`/staff/customers/${encodeURIComponent(lookup.trim().toUpperCase())}`);
  };

  return (
    <div className="page page--wide">
      <p className="eyebrow">Studio dashboard</p>
      <h1>Hi {staff?.name || 'Candi'}</h1>

      <div className="stats">
        <button className="stat stat--pink" onClick={() => { setTab('bookings'); setFilter('pending'); }}><strong>{stats?.pending ?? '–'}</strong>requests to review</button>
        <button className="stat stat--mustard" onClick={() => { setTab('bookings'); setFilter('today'); }}><strong>{stats?.today ?? '–'}</strong>appointments today</button>
        <button className="stat stat--sage" onClick={() => { setTab('bookings'); setFilter('upcoming'); }}><strong>{stats?.upcoming ?? '–'}</strong>upcoming confirmed</button>
        <button className="stat" onClick={() => setTab('customers')}><strong>{stats?.customers ?? '–'}</strong>customers</button>
      </div>

      <form className="lookup" onSubmit={goToId}>
        <label>
          Look up a customer ID
          <div className="inline">
            <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="CT-12345" />
            <button className="btn btn--primary">Open</button>
          </div>
        </label>
      </form>

      <div className="tabs">
        <button className={tab === 'bookings' ? 'is-active' : ''} onClick={() => setTab('bookings')}>Bookings</button>
        <button className={tab === 'customers' ? 'is-active' : ''} onClick={() => setTab('customers')}>Customers</button>
        <button className={tab === 'settings' ? 'is-active' : ''} onClick={() => setTab('settings')}>Settings</button>
        <input aria-label="Search bookings and customers" className="tabs__search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, ID…" />
      </div>
      {error && <div className="alert" role="alert">{error}</div>}

      {tab === 'bookings' && (
        <>
          <div className="chips">
            {FILTERS.map((f) => (
              <button key={f.key} className={`chip ${filter === f.key ? 'chip--active' : ''}`} onClick={() => setFilter(f.key)}>{f.label}</button>
            ))}
          </div>
          {!bookings ? <p className="muted">Loading…</p> : !bookings.length ? <p className="muted">Nothing here right now.</p> : (
            <div className="table">
              <div className="table__head"><span>When</span><span>Customer</span><span>Idea</span><span>3D</span><span>Status</span></div>
              {bookings.map((b) => (
                <Link to={`/staff/bookings/${b.id}`} key={b.id} className="table__row">
                  <span><strong>{formatDate(b.date)}</strong><br />{formatTime(b.time)}</span>
                  <span>{b.customer.firstName} {b.customer.lastName}<br /><span className="idchip">{b.customer.customerCode}</span></span>
                  <span className="clamp">{b.description}</span>
                  <span>{b.placementCount ? `${b.placementCount} placed` : '–'}</span>
                  <span><span className={`status status--${b.status}`}>{STATUS_LABELS[b.status]}</span></span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'settings' && (
        <div className="card page--narrow" style={{ margin: 0 }}>
          <h3>Your name</h3>
          <form className="form" onSubmit={saveName}>
            <label>Name shown on the dashboard<input value={nameInput} onChange={(e) => setNameInput(e.target.value)} maxLength={60} required /></label>
            <button className="btn btn--primary btn--small">Save name</button>
            {nameMsg && <div className="ok" role="status">{nameMsg}</div>}
          </form>
          <h3>Change your password</h3>
          <p className="muted small">Logged in as {staff?.email}. Changing it logs you out everywhere else.</p>
          <PasswordForm endpoint="/staff/password" />
        </div>
      )}

      {tab === 'customers' && (
        !customers ? <p className="muted">Loading…</p> : !customers.length ? <p className="muted">No customers found.</p> : (
          <div className="table table--customers">
            <div className="table__head"><span>ID</span><span>Name</span><span>Contact</span><span>Bookings</span></div>
            {customers.map((c) => (
              <Link to={`/staff/customers/${c.customerCode}`} key={c.id} className="table__row">
                <span className="idchip">{c.customerCode}</span>
                <span>{c.firstName} {c.lastName}</span>
                <span>{c.email}<br /><span className="muted">{c.phone}</span></span>
                <span>{c.bookingCount}{c.lastBooking && <span className="muted small"> · last {formatDate(c.lastBooking)}</span>}</span>
              </Link>
            ))}
          </div>
        )
      )}
    </div>
  );
}
