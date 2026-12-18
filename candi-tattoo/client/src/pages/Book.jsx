import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, formatTime } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import DesignStudio from '../components/DesignStudio.jsx';
import { placementLabel } from '../lib/mannequin.js';
import BookingViewer from '../components/BookingViewer.jsx';
import { useTitle } from '../lib/useTitle.js';

const STEPS = ['Your ID', 'Design on the body', 'Details & time', 'Review'];
const SIZES = ['Tiny (under 2 in)', 'Small (2 to 4 in)', 'Medium (4 to 6 in)', 'Large (6 in +)', 'Not sure'];
const COLORS = ['Black & grey', 'Color', 'Fine line', 'Not sure'];

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default function Book() {
  const auth = useAuth();
  const [step, setStep] = useState(0);
  const [who, setWho] = useState(null); // { customerCode, firstName, email? }
  const [idForm, setIdForm] = useState({ customerCode: '', email: '' });
  const [idError, setIdError] = useState('');
  const [design, setDesign] = useState({ designs: [], placements: [] });
  const [details, setDetails] = useState({ description: '', size: '', colorStyle: '', budget: '', date: '', time: '' });
  const [schedule, setSchedule] = useState(null);
  const [slots, setSlots] = useState({ loading: false, open: false, slots: [], reason: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [openDays, setOpenDays] = useState([]);
  useTitle('Book an appointment');

  // Warn before leaving the page with an unfinished booking (e.g. after placing designs).
  useEffect(() => {
    if (done || step === 0) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [step, done]);

  // Logged-in customers are identified automatically by their ID.
  useEffect(() => {
    if (auth.role === 'customer') {
      setWho({ customerCode: auth.customer.customerCode, firstName: auth.customer.firstName, loggedIn: true });
      setStep((s) => (s === 0 ? 1 : s));
    }
  }, [auth.role, auth.customer]);

  useEffect(() => {
    api('/schedule').then(setSchedule).catch(() => {});
  }, []);

  useEffect(() => {
    if (step === 2) api('/availability/next?count=8').then((r) => setOpenDays(r.days)).catch(() => {});
  }, [step]);

  useEffect(() => {
    if (!details.date) return;
    setSlots((s) => ({ ...s, loading: true }));
    api(`/availability?date=${details.date}`)
      .then((r) => setSlots({ loading: false, ...r }))
      .catch((e) => setSlots({ loading: false, open: false, slots: [], reason: e.message }));
  }, [details.date]);

  const verifyId = async (e) => {
    e.preventDefault();
    setIdError('');
    try {
      const r = await api('/customers/verify-id', { method: 'POST', body: idForm });
      setWho({ customerCode: r.customerCode, firstName: r.firstName, email: idForm.email.trim() });
      setStep(1);
    } catch (err) {
      setIdError(err.message);
    }
  };

  const set = (k) => (e) => setDetails({ ...details, [k]: e.target.value });
  const detailsReady = details.description.trim() && details.date && details.time;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const body = {
        ...details,
        designData: design.placements.length || design.designs.length ? design : null,
        ...(who.loggedIn ? {} : { customerCode: who.customerCode, email: who.email }),
      };
      const r = await api('/bookings', { method: 'POST', body });
      setDone(r.booking);
    } catch (err) {
      setError(err.message);
      if (/taken/.test(err.message)) setStep(2);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="page page--narrow">
        <div className="card center">
          <p className="eyebrow">Request sent</p>
          <h1>Thanks, {who.firstName}!</h1>
          <p>
            Your request for <strong>{formatDate(done.date)} at {formatTime(done.time)}</strong> is with Candi.
            It’s linked to your customer ID <strong>{who.customerCode}</strong>, so she can see your design placement and details right away.
            You’ll see the status change once she confirms.
          </p>
          {who.loggedIn ? <Link className="btn btn--primary" to="/account">See my bookings</Link> : <Link className="btn btn--primary" to="/login">Log in to track it</Link>}
        </div>
      </div>
    );
  }

  const minDate = schedule ? addDays(schedule.today, 1) : undefined;
  const maxDate = schedule ? addDays(schedule.today, schedule.maxDaysAhead) : undefined;

  return (
    <div className="page page--wide">
      <p className="eyebrow">Book with Candi</p>
      <h1>Book an appointment</h1>
      <ol className="stepper">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'is-current' : i < step ? 'is-done' : ''}>
            <button type="button" disabled={i > step || (i === 0 && who?.loggedIn)} onClick={() => setStep(i)}>
              <span>{i + 1}</span> {s}
            </button>
          </li>
        ))}
      </ol>

      {who && step > 0 && (
        <div className="whobar">
          Booking as <strong>{who.firstName}</strong> · Customer ID <span className="idchip">{who.customerCode}</span>
          {!who.loggedIn && <button className="linklike" onClick={() => { setWho(null); setStep(0); }}>Not you?</button>}
        </div>
      )}

      {step === 0 && auth.role === 'staff' && (
        <div className="whobar">You’re logged in as Candi. Enter a customer’s ID and email below to book on their behalf.</div>
      )}
      {step === 0 && (
        <div className="grid2">
          <div className="card">
            <h2>Book with your customer ID</h2>
            <p className="muted">The fastest way. Your ID ties this booking to your profile so Candi has your details and history.</p>
            <form className="form" onSubmit={verifyId}>
              <label>Customer ID<input value={idForm.customerCode} onChange={(e) => setIdForm({ ...idForm, customerCode: e.target.value })} placeholder="CT-12345" required /></label>
              <label>Email on your account<input type="email" value={idForm.email} onChange={(e) => setIdForm({ ...idForm, email: e.target.value })} required /></label>
              {idError && <div className="alert" role="alert">{idError}</div>}
              <button className="btn btn--primary">Continue</button>
            </form>
            <p className="muted small">Or <Link to="/login?next=/book">log in</Link> and your ID is filled in for you.</p>
          </div>
          <div className="card card--pink">
            <h2>First time?</h2>
            <p>Create a free account in under a minute. You’ll get your own customer ID to use for this and every future booking.</p>
            <Link className="btn btn--primary" to="/register?next=/book">Create account & get my ID</Link>
          </div>
        </div>
      )}

      {step === 1 && (
        <>
          <p className="muted">
            Show Candi what you’re imagining. Upload your own design (or pick a flash design), then click anywhere on the body to place it.
            Drag to spin the body around. You can place more than one.
          </p>
          <DesignStudio value={design} onChange={setDesign} />
          <div className="actions">
            <button className="btn btn--primary" onClick={() => setStep(2)}>
              {design.placements.length ? 'Next: details & time' : 'Skip for now'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <div className="card">
          <div className="form">
            <label>
              Describe your tattoo idea
              <textarea rows={4} value={details.description} onChange={set('description')} maxLength={2000} placeholder="What it is, any meaning, references, things you definitely want or don’t want…" />
            </label>
            <div className="row3">
              <label>Size<select value={details.size} onChange={set('size')}><option value="">Choose…</option>{SIZES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label>Style<select value={details.colorStyle} onChange={set('colorStyle')}><option value="">Choose…</option>{COLORS.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label>Budget (optional)<input value={details.budget} onChange={set('budget')} placeholder="e.g. $200 to $300" maxLength={60} /></label>
            </div>
            {!!openDays.length && (
              <div>
                <div className="fieldlabel">Next open days</div>
                <div className="chips">
                  {openDays.map((d) => (
                    <button type="button" key={d.date} className={`chip ${details.date === d.date ? 'chip--active' : ''}`} onClick={() => setDetails({ ...details, date: d.date, time: '' })}>
                      {formatDate(d.date).replace(/, \d{4}$/, '')} <small>({d.free} free)</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label>
              Or choose any date
              <input type="date" value={details.date} min={minDate} max={maxDate} onChange={(e) => setDetails({ ...details, date: e.target.value, time: '' })} />
              <span className="hint">Candi tattoos Tuesday to Saturday.</span>
            </label>
            {details.date && (
              <div>
                {slots.loading ? <p className="muted">Checking times…</p> : !slots.open ? <div className="alert" role="alert">{slots.reason}</div> : (
                  <div className="slots">
                    {slots.slots.map((s) => (
                      <button type="button" key={s.time} disabled={!s.available} className={`slot ${details.time === s.time ? 'slot--active' : ''}`} onClick={() => setDetails({ ...details, time: s.time })}>
                        {formatTime(s.time)}{!s.available && <small>Booked</small>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {error && <div className="alert" role="alert">{error}</div>}
          </div>
          <div className="actions">
            {!detailsReady && <span className="hint">Add a description, date and time to continue.</span>}
            <button className="btn btn--ghost-dark" onClick={() => setStep(1)}>Back</button>
            <button className="btn btn--primary" disabled={!detailsReady} onClick={() => setStep(3)}>Review</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h2>Check everything</h2>
          <dl className="summary">
            <dt>Customer ID</dt><dd>{who.customerCode} ({who.firstName})</dd>
            <dt>When</dt><dd>{formatDate(details.date)} at {formatTime(details.time)}</dd>
            <dt>Idea</dt><dd>{details.description}</dd>
            <dt>Size / style</dt><dd>{details.size || 'Not given'} · {details.colorStyle || 'Not given'}</dd>
            <dt>Budget</dt><dd>{details.budget || 'Not given'}</dd>
            <dt>3D placement</dt>
            <dd>
              {design.placements.length
                ? design.placements.map((p, i) => <div key={i}>{design.designs.find((d) => d.id === p.designId)?.name} on {placementLabel(p.part, p.point, p.normal)}{p.note && ` (“${p.note}”)`}</div>)
                : 'None'}
            </dd>
          </dl>
          {!!design.placements.length && <BookingViewer designData={design} height={360} />}
          {error && <div className="alert" role="alert">{error}</div>}
          <div className="actions">
            <button className="btn btn--ghost-dark" onClick={() => setStep(2)}>Back</button>
            <button className="btn btn--mustard" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Send booking request'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
