import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDate, formatTime, STATUS_LABELS } from '../lib/api.js';
import { useTitle } from '../lib/useTitle.js';

export default function StaffCustomer() {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [temp, setTemp] = useState('');
  useTitle(`Customer ${code}`);

  const resetPassword = async () => {
    if (!window.confirm('Give this customer a new temporary password? Their old password will stop working.')) return;
    try {
      const r = await api(`/staff/customers/${encodeURIComponent(code)}/reset-password`, { method: 'POST', body: {} });
      setTemp(r.temporaryPassword);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    setData(null);
    setError('');
    api(`/staff/customers/${encodeURIComponent(code)}`).then(setData).catch((e) => setError(e.message));
  }, [code]);

  if (error) return <div className="page"><div className="alert" role="alert">{error}</div><Link to="/staff">Back to dashboard</Link></div>;
  if (!data) return <div className="page"><p className="muted">Loading…</p></div>;
  const c = data.customer;

  return (
    <div className="page">
      <Link to="/staff" className="small">← Back to dashboard</Link>
      <p className="eyebrow">Customer</p>
      <h1>{c.firstName} {c.lastName} <span className="idchip idchip--big">{c.customerCode}</span></h1>
      <p>
        <a href={`mailto:${c.email}`}>{c.email}</a>{c.phone && <> · <a href={`tel:${c.phone}`}>{c.phone}</a></>}
        <br /><span className="muted small">Customer since {new Date(c.createdAt).toLocaleDateString()}</span>
      </p>
      <div className="card card--pink" style={{ maxWidth: 560 }}>
        <strong>Customer forgot their password?</strong>
        <p className="small">Create a temporary one and tell it to them. They can change it from their account page.</p>
        {temp ? (
          <p>Temporary password: <span className="idchip idchip--big">{temp}</span></p>
        ) : (
          <button className="btn btn--ghost-dark btn--small" onClick={resetPassword}>Create temporary password</button>
        )}
      </div>
      <h2>Bookings ({data.bookings.length})</h2>
      {!data.bookings.length ? <p className="muted">No bookings yet.</p> : (
        <div className="list">
          {data.bookings.map((b) => (
            <Link key={b.id} to={`/staff/bookings/${b.id}`} className="listrow">
              <div>
                <strong>{formatDate(b.date)}</strong> · {formatTime(b.time)}
                <div className="muted small clamp">{b.description}</div>
              </div>
              <span>{b.placementCount ? `${b.placementCount} placed in 3D` : ''}</span>
              <span className={`status status--${b.status}`}>{STATUS_LABELS[b.status]}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
