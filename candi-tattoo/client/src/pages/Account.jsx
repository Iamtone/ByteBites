import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, formatTime, STATUS_LABELS } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import BookingViewer from '../components/BookingViewer.jsx';
import Modal from '../components/Modal.jsx';
import PasswordForm from '../components/PasswordForm.jsx';
import { useTitle } from '../lib/useTitle.js';

export default function Account() {
  const { customer, setSession } = useAuth();
  useTitle('My account');
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState({ firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone || '' });
  const [showPassword, setShowPassword] = useState(false);
  const closeModal = useCallback(() => setOpen(null), []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const r = await api('/me', { method: 'PATCH', body: profile });
      setSession((s) => ({ ...s, customer: r.customer }));
      setEditing(false);
    } catch (err) {
      setError(err.message);
    }
  };
  const [bookings, setBookings] = useState(null);
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/me/bookings').then((r) => setBookings(r.bookings)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const view = async (id) => {
    try {
      const r = await api(`/me/bookings/${id}`);
      setOpen(r.booking);
    } catch (e) {
      setError(e.message);
    }
  };

  const cancel = async (b) => {
    if (!window.confirm(`Cancel your booking on ${formatDate(b.date)}?`)) return;
    try {
      await api(`/me/bookings/${b.id}/cancel`, { method: 'POST' });
      setOpen(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const copy = () => {
    navigator.clipboard?.writeText(customer.customerCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="page">
      <p className="eyebrow">My account</p>
      <h1>Hi, {customer.firstName}</h1>
      <div className="grid2">
        <div className="card card--sage">
          <h3>Your customer ID</h3>
          <div className="idbadge">{customer.customerCode}</div>
          <button className="btn btn--ghost btn--small" onClick={copy}>{copied ? 'Copied!' : 'Copy ID'}</button>
          <p className="small">Use this ID when you book so Candi instantly knows it’s you.</p>
        </div>
        <div className="card">
          <h3>Your details</h3>
          {editing ? (
            <form className="form" onSubmit={saveProfile}>
              <div className="row2">
                <label>First name<input value={profile.firstName} onChange={(e) => setProfile({ ...profile, firstName: e.target.value })} required /></label>
                <label>Last name<input value={profile.lastName} onChange={(e) => setProfile({ ...profile, lastName: e.target.value })} required /></label>
              </div>
              <label>Phone<input type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></label>
              <div className="btnrow">
                <button className="btn btn--primary btn--small">Save</button>
                <button type="button" className="btn btn--ghost-dark btn--small" onClick={() => setEditing(false)}>Cancel</button>
              </div>
            </form>
          ) : (
            <>
              <p>{customer.firstName} {customer.lastName}<br />{customer.email}<br />{customer.phone || <span className="muted">No phone added</span>}</p>
              <div className="btnrow">
                <Link to="/book" className="btn btn--primary">Book a new appointment</Link>
                <button className="btn btn--ghost-dark btn--small" onClick={() => setEditing(true)}>Edit details</button>
                <button className="btn btn--ghost-dark btn--small" onClick={() => setShowPassword((v) => !v)}>Change password</button>
              </div>
            </>
          )}
          {showPassword && <PasswordForm endpoint="/me/password" />}
        </div>
      </div>

      <h2>My bookings</h2>
      {error && <div className="alert" role="alert">{error}</div>}
      {!bookings ? <p className="muted">Loading…</p> : !bookings.length ? (
        <p className="muted">No bookings yet. <Link to="/book">Book your first one</Link>.</p>
      ) : (
        <div className="list">
          {bookings.map((b) => (
            <div key={b.id} className="listrow">
              <div>
                <strong>{formatDate(b.date)}</strong> · {formatTime(b.time)}
                <div className="muted small clamp">{b.description}</div>
                {b.customerMessage && <div className="small candi-msg">Message from Candi: {b.customerMessage}</div>}
              </div>
              <span className={`status status--${b.status}`}>{STATUS_LABELS[b.status]}</span>
              <button className="btn btn--small btn--ghost-dark" onClick={() => view(b.id)}>View</button>
            </div>
          ))}
        </div>
      )}

      {open && (
        <Modal title="Booking details" onClose={closeModal}>
            <h2>{formatDate(open.date)} at {formatTime(open.time)}</h2>
            <span className={`status status--${open.status}`}>{STATUS_LABELS[open.status]}</span>
            {open.customerMessage && <div className="ok"><strong>Message from Candi:</strong> {open.customerMessage}</div>}
            <p className="prewrap">{open.description}</p>
            <p className="muted small">{[open.size, open.colorStyle, open.budget].filter(Boolean).join(' · ')}</p>
            <BookingViewer designData={open.designData} height={380} />
            {['pending', 'confirmed'].includes(open.status) && (
              <button className="btn btn--ghost-dark" onClick={() => cancel(open)}>Cancel this booking</button>
            )}
        </Modal>
      )}
    </div>
  );
}
