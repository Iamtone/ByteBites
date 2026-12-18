import { useState } from 'react';
import { api } from '../lib/api.js';

// Change-password form used by both customers and Candi.
export default function PasswordForm({ endpoint }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    if (form.newPassword !== form.confirm) return setError('The two new passwords don’t match.');
    setBusy(true);
    try {
      await api(endpoint, { method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setMsg('Password changed. Any other devices have been logged out.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <form className="form" onSubmit={submit}>
      <label>Current password<input type="password" value={form.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" required /></label>
      <label>New password<input type="password" value={form.newPassword} onChange={set('newPassword')} autoComplete="new-password" minLength={8} required /><span className="hint">At least 8 characters</span></label>
      <label>Type the new password again<input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required /></label>
      {error && <div className="alert" role="alert">{error}</div>}
      {msg && <div className="ok" role="status">{msg}</div>}
      <button className="btn btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
    </form>
  );
}
