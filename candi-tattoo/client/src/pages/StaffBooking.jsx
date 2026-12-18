import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDate, formatTime, STATUS_LABELS } from '../lib/api.js';
import BookingViewer from '../components/BookingViewer.jsx';
import { useTitle } from '../lib/useTitle.js';

const ACTIONS = {
  pending: [['confirmed', 'Confirm', 'btn--primary'], ['declined', 'Decline', 'btn--ghost-dark']],
  confirmed: [['completed', 'Mark completed', 'btn--mustard'], ['cancelled', 'Cancel appointment', 'btn--ghost-dark']],
  declined: [['pending', 'Move back to review', 'btn--ghost-dark']],
  cancelled: [['pending', 'Move back to review', 'btn--ghost-dark']],
  completed: [],
};

export default function StaffBooking() {
  const { id } = useParams();
  const [b, setB] = useState(null);
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [resched, setResched] = useState({ date: '', time: '' });
  const [slots, setSlots] = useState([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  useTitle(`Booking #${id}`);

  useEffect(() => {
    api(`/staff/bookings/${id}`)
      .then((r) => {
        setB(r.booking);
        setNotes(r.booking.staffNotes || '');
        setMessage(r.booking.customerMessage || '');
        setResched({ date: r.booking.date, time: r.booking.time });
      })
      .catch((e) => setError(e.message));
    api('/schedule').then((s) => setSlots(s.slotTimes)).catch(() => {});
  }, [id]);

  const patch = async (body, okMsg) => {
    setError('');
    setMsg('');
    try {
      const r = await api(`/staff/bookings/${id}`, { method: 'PATCH', body });
      setB((old) => ({ ...old, ...r.booking, designData: old.designData }));
      setMsg(okMsg);
    } catch (e) {
      setError(e.message);
    }
  };

  if (error && !b) return <div className="page"><div className="alert" role="alert">{error}</div><Link to="/staff">Back to dashboard</Link></div>;
  if (!b) return <div className="page"><p className="muted">Loading…</p></div>;

  return (
    <div className="page page--wide">
      <Link to="/staff" className="small">← Back to dashboard</Link>
      <div className="headrow">
        <div>
          <p className="eyebrow">Booking #{b.id}</p>
          <h1>{formatDate(b.date)} · {formatTime(b.time)}</h1>
        </div>
        <span className={`status status--${b.status} status--big`}>{STATUS_LABELS[b.status]}</span>
      </div>

      <div className="grid-side">
        <div className="card">
          <h3>Their idea, on the body</h3>
          <BookingViewer designData={b.designData} height={540} />
        </div>
        <div className="stack">
          <div className="card card--sage">
            <h3>Customer</h3>
            <p>
              <strong>{b.customer.firstName} {b.customer.lastName}</strong><br />
              <Link to={`/staff/customers/${b.customer.customerCode}`} className="idchip">{b.customer.customerCode}</Link><br />
              <a href={`mailto:${b.customer.email}`}>{b.customer.email}</a><br />
              {b.customer.phone && <a href={`tel:${b.customer.phone}`}>{b.customer.phone}</a>}
            </p>
          </div>
          <div className="card">
            <h3>Request</h3>
            <p className="prewrap">{b.description}</p>
            <dl className="summary summary--tight">
              <dt>Size</dt><dd>{b.size || '–'}</dd>
              <dt>Style</dt><dd>{b.colorStyle || '–'}</dd>
              <dt>Budget</dt><dd>{b.budget || '–'}</dd>
              <dt>Requested</dt><dd>{new Date(b.createdAt).toLocaleString()}</dd>
            </dl>
          </div>
          <div className="card">
            <h3>Actions</h3>
            <div className="btnrow">
              {ACTIONS[b.status].map(([status, label, cls]) => (
                <button key={status} className={`btn ${cls}`} onClick={() => patch({ status }, `Marked as ${STATUS_LABELS[status].toLowerCase()}`)}>{label}</button>
              ))}
            </div>
            <h4>Reschedule</h4>
            <div className="inline">
              <input type="date" aria-label="New date" value={resched.date} onChange={(e) => setResched({ ...resched, date: e.target.value })} />
              <select aria-label="New time" value={resched.time} onChange={(e) => setResched({ ...resched, time: e.target.value })}>
                {slots.map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}
              </select>
              <button className="btn btn--ghost-dark btn--small" onClick={() => patch(resched, 'Rescheduled')}>Save</button>
            </div>
            <h4 id="notes-label">Private notes</h4>
            <textarea aria-labelledby="notes-label" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only you can see these." />
            <button className="btn btn--primary btn--small" onClick={() => patch({ staffNotes: notes }, 'Notes saved')}>Save notes</button>
            <h4 id="msg-label">Message to the customer</h4>
            <textarea aria-labelledby="msg-label" rows={3} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} placeholder="They see this on their account, e.g. deposit details or what to bring." />
            <button className="btn btn--ghost-dark btn--small" onClick={() => patch({ customerMessage: message }, 'Message saved. The customer will see it on their account.')}>Save message</button>
            {msg && <div className="ok" role="status">{msg}</div>}
            {error && <div className="alert" role="alert">{error}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
