import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, CalendarDays, Check, ChevronDown, CircleHelp, Clock3,
  LayoutDashboard, Menu, Plus, Search, ShieldCheck,
  Sparkles, Users, X, ArrowUpRight, Instagram,
  Mail, Pencil, Trash2, Eye, Palette,
} from 'lucide-react';
import BodyCanvas3D, { bodyRegions, type SurfacePlacement } from './components/BodyCanvas3D';

type View = 'dashboard' | 'appointments' | 'artists' | 'studio' | 'website';
type Status = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled';
type Appointment = {
  id: number;
  client: string;
  email: string;
  date: string;
  time: string;
  artist: string;
  style: string;
  status: Status;
  region: string;
  size: number;
  notes: string;
};

const initialAppointments: Appointment[] = [
  { id: 1001, client: 'Taylor Brooks', email: 'taylor@example.com', date: '2026-11-06', time: '10:30', artist: 'Alex Morgan', style: 'Black & Grey', status: 'Confirmed', region: 'Left forearm', size: 4, notes: 'Botanical sleeve consultation' },
  { id: 1002, client: 'Morgan Ellis', email: 'morgan@example.com', date: '2026-11-06', time: '13:00', artist: 'Jordan Lee', style: 'Fine Line', status: 'Pending', region: 'Chest', size: 3, notes: 'Small floral design' },
  { id: 1003, client: 'Casey Rivera', email: 'casey@example.com', date: '2026-11-07', time: '11:00', artist: 'Sam Rivera', style: 'Traditional', status: 'Confirmed', region: 'Right upper arm', size: 5, notes: 'Traditional flash reference' },
  { id: 1004, client: 'Jamie Chen', email: 'jamie@example.com', date: '2026-11-08', time: '15:30', artist: 'Alex Morgan', style: 'Black & Grey', status: 'Completed', region: 'Upper back', size: 6, notes: 'Shading touch-up' },
  { id: 1005, client: 'Avery Patel', email: 'avery@example.com', date: '2026-11-09', time: '12:00', artist: 'Jordan Lee', style: 'Fine Line', status: 'Pending', region: 'Left thigh', size: 4, notes: 'Custom geometric concept' },
];

const artists = [
  { name: 'Alex Morgan', specialty: 'Black & Grey Tattoos', description: 'Detailed shading, realism, and larger custom compositions.', initials: 'AM', color: 'plum', availability: 'Available Friday' },
  { name: 'Jordan Lee', specialty: 'Fine Line Tattoos', description: 'Elegant minimal designs, delicate linework, and florals.', initials: 'JL', color: 'rose', availability: 'Available Saturday' },
  { name: 'Sam Rivera', specialty: 'Traditional Tattoos', description: 'Bold outlines, classic colors, and traditional flash designs.', initials: 'SR', color: 'sand', availability: 'Available Sunday' },
];

const navigation: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'studio', label: 'Tattoo Studio', icon: Palette },
  { id: 'website', label: 'Website Preview', icon: Eye },
];

function readAppointments(): Appointment[] {
  try {
    const saved = localStorage.getItem('bytebites-appointments-v1');
    return saved ? JSON.parse(saved) as Appointment[] : initialAppointments;
  } catch {
    return initialAppointments;
  }
}

function formatDate(date: string) {
  if (!date) return 'Not set';
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function formatTime(time: string) {
  if (!time) return 'Not set';
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function StatusPill({ status }: { status: Status }) {
  return <span className={`status-pill status-${status.toLowerCase()}`}>{status}</span>;
}

function App() {
  const [view, setView] = useState<View>('dashboard');
  const [appointments, setAppointments] = useState<Appointment[]>(readAppointments);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [region, setRegion] = useState('Left forearm');
  const [size, setSize] = useState(4);
  const [placement3D, setPlacement3D] = useState<SurfacePlacement | null>(null);
  const [placementArtist, setPlacementArtist] = useState('Alex Morgan');
  const [placementClient, setPlacementClient] = useState('');
  const [placementStyle, setPlacementStyle] = useState('Black & Grey');
  const [savedPlacement, setSavedPlacement] = useState(false);

  const persistAppointments = (next: Appointment[]) => {
    setAppointments(next);
    try {
      localStorage.setItem('bytebites-appointments-v1', JSON.stringify(next));
    } catch {
      // The dashboard still works for this session if browser storage is unavailable.
    }
  };

  const filteredAppointments = useMemo(() => appointments.filter((appointment) => {
    const matchesSearch = `${appointment.client} ${appointment.artist} ${appointment.style} ${appointment.email}`
      .toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || appointment.status === statusFilter;
    return matchesSearch && matchesStatus;
  }), [appointments, searchTerm, statusFilter]);

  const upcomingAppointments = appointments
    .filter((appointment) => appointment.status === 'Pending' || appointment.status === 'Confirmed')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const localToday = new Date();
  const today = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;
  const todayCount = appointments.filter((appointment) => appointment.date === today && appointment.status !== 'Cancelled').length;
  const pendingCount = appointments.filter((appointment) => appointment.status === 'Pending').length;
  const confirmedCount = appointments.filter((appointment) => appointment.status === 'Confirmed').length;

  function saveAppointment(form: HTMLFormElement) {
    const data = new FormData(form);
    const nextAppointment: Appointment = {
      id: editingAppointment?.id ?? Date.now(),
      client: String(data.get('client') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      date: String(data.get('date') ?? ''),
      time: String(data.get('time') ?? ''),
      artist: String(data.get('artist') ?? 'Alex Morgan'),
      style: String(data.get('style') ?? 'Black & Grey'),
      status: String(data.get('status') ?? 'Pending') as Status,
      region: String(data.get('region') ?? 'Left forearm'),
      size: Number(data.get('size') ?? 4),
      notes: String(data.get('notes') ?? '').trim(),
    };
    if (!nextAppointment.client || !nextAppointment.email || !nextAppointment.date || !nextAppointment.time) return;
    const next = editingAppointment
      ? appointments.map((appointment) => appointment.id === editingAppointment.id ? nextAppointment : appointment)
      : [...appointments, nextAppointment];
    persistAppointments(next);
    setShowAppointmentForm(false);
    setEditingAppointment(null);
  }

  function updateStatus(id: number, status: Status) {
    persistAppointments(appointments.map((appointment) => appointment.id === id ? { ...appointment, status } : appointment));
  }

  function deleteAppointment(id: number) {
    const next = appointments.filter((appointment) => appointment.id !== id);
    persistAppointments(next);
  }

  function openNewAppointment() {
    setEditingAppointment(null);
    setShowAppointmentForm(true);
  }

  function openEditAppointment(appointment: Appointment) {
    setEditingAppointment(appointment);
    setShowAppointmentForm(true);
  }

  const pageTitle: Record<View, string> = {
    dashboard: 'Studio Overview', appointments: 'Appointments', artists: 'Our Artists',
    studio: 'Tattoo Placement Studio', website: 'Website Preview',
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark">B<span>+</span></div>
          <div><div className="brand-name">ByteBites <span>INK</span></div><div className="brand-subtitle">TATTOO STUDIO</div></div>
          <button className="sidebar-close icon-button" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={19} /></button>
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => { setView(item.id); setMobileNavOpen(false); }}>
              <Icon size={18} /><span>{item.label}</span>{item.id === 'appointments' && pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><div className="help-icon"><CircleHelp size={18} /></div><strong>Need a hand?</strong><p>This is a student-project demo. Sample records are stored in this browser.</p></div>
          <div className="profile-row"><div className="profile-avatar">BB</div><div className="profile-copy"><strong>Studio Admin</strong><span>Demo workspace</span></div><ChevronDown size={16} /></div>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button icon-button" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={21} /></button>
            <div><div className="breadcrumb">BYTEBITES INK <span>/</span> {pageTitle[view].toUpperCase()}</div><h1>{pageTitle[view]}</h1></div>
          </div>
          <div className="topbar-actions"><span className="demo-indicator"><span /> Demo data</span><button className="primary-button" onClick={openNewAppointment}><Plus size={17} /> New appointment</button></div>
        </header>

        {view === 'dashboard' && <section className="page-content">
          <div className="welcome-banner">
            <div><span className="eyebrow"><Sparkles size={13} /> YOUR CREATIVE WORKSPACE</span><h2>Make room for <em>great art.</em></h2><p>Keep the studio organized, manage bookings, and plan each tattoo with care.</p></div>
            <div className="banner-stamp"><span>BB</span><small>CREATE<br />WITH INTENT</small></div>
          </div>
          <div className="section-heading"><div><h2>Studio at a glance</h2><p>Here’s what’s happening around the studio.</p></div><span className="date-label"><CalendarDays size={15} /> {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span></div>
          <div className="stats-grid">
            <StatCard icon={<CalendarDays size={19} />} label="Today's appointments" value={todayCount.toString()} note="Scheduled for today" tone="pink" />
            <StatCard icon={<Clock3 size={19} />} label="Awaiting confirmation" value={pendingCount.toString()} note="Needs a studio review" tone="gold" />
            <StatCard icon={<Check size={19} />} label="Confirmed bookings" value={confirmedCount.toString()} note="Ready on the schedule" tone="green" />
            <StatCard icon={<Users size={19} />} label="Studio artists" value={artists.length.toString()} note="Available artist profiles" tone="purple" />
          </div>
          <div className="dashboard-grid">
            <section className="panel upcoming-panel">
              <div className="panel-heading"><div><h3>Upcoming appointments</h3><p>Your next scheduled sessions</p></div><button className="quiet-button" onClick={() => setView('appointments')}>View all <ArrowUpRight size={15} /></button></div>
              {upcomingAppointments.length === 0 ? <EmptyState message="No upcoming appointments yet." /> : <div className="appointment-list">
                {upcomingAppointments.slice(0, 5).map((appointment) => <div className="appointment-row" key={appointment.id}>
                  <div className="appointment-date"><strong>{new Date(`${appointment.date}T12:00:00`).toLocaleDateString('en-US', { day: '2-digit' })}</strong><span>{new Date(`${appointment.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short' })}</span></div>
                  <div className="appointment-main"><strong>{appointment.client}</strong><span>{appointment.style} · {appointment.artist}</span></div>
                  <div className="appointment-time">{formatTime(appointment.time)}</div><StatusPill status={appointment.status} />
                </div>)}
              </div>}
            </section>
            <section className="panel quick-panel">
              <div className="panel-heading"><div><h3>Quick actions</h3><p>Jump into your workflow</p></div><Sparkles size={18} className="muted-icon" /></div>
              <button className="quick-action" onClick={openNewAppointment}><span className="quick-icon pink-icon"><Plus size={18} /></span><span><strong>Create appointment</strong><small>Add a new client booking</small></span><ArrowUpRight size={16} /></button>
              <button className="quick-action" onClick={() => setView('studio')}><span className="quick-icon purple-icon"><Palette size={18} /></span><span><strong>Plan tattoo placement</strong><small>Explore placement on the 3D model</small></span><ArrowUpRight size={16} /></button>
              <button className="quick-action" onClick={() => setView('artists')}><span className="quick-icon gold-icon"><Users size={18} /></span><span><strong>Meet the artists</strong><small>Review studio specialties</small></span><ArrowUpRight size={16} /></button>
            </section>
          </div>
          <section className="panel note-panel"><div className="note-icon"><ShieldCheck size={20} /></div><div><strong>Built for a smooth studio experience</strong><p>This version is a front-end prototype. Appointment changes are saved in your browser only. A shared team database, user accounts, and real booking notifications require a backend integration.</p></div></section>
        </section>}

        {view === 'appointments' && <section className="page-content">
          <div className="page-intro-row"><div><p className="eyebrow plain-eyebrow">SCHEDULE & CLIENT BOOKINGS</p><p className="intro-copy">Review requests, confirm sessions, and keep every appointment in one place.</p></div><button className="primary-button" onClick={openNewAppointment}><Plus size={17} /> Add appointment</button></div>
          <div className="stats-strip"><span><strong>{appointments.length}</strong> Total records</span><span><strong>{pendingCount}</strong> Pending</span><span><strong>{confirmedCount}</strong> Confirmed</span><span><strong>{appointments.filter((a) => a.status === 'Completed').length}</strong> Completed</span></div>
          <section className="panel table-panel"><div className="table-toolbar"><div className="search-field"><Search size={17} /><input aria-label="Search appointments" placeholder="Search clients, artists, styles..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} /></div><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All</option><option>Pending</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></div>
            {filteredAppointments.length === 0 ? <EmptyState message="No appointments match your search." /> : <div className="table-scroll"><table className="appointments-table"><thead><tr><th>CLIENT</th><th>DATE & TIME</th><th>ARTIST</th><th>STYLE / PLACEMENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
              {filteredAppointments.map((appointment) => <tr key={appointment.id}><td><strong>{appointment.client}</strong><small>{appointment.email}</small></td><td>{formatDate(appointment.date)}<small>{formatTime(appointment.time)}</small></td><td>{appointment.artist}</td><td>{appointment.style}<small>{appointment.region} · {appointment.size} in</small></td><td><StatusPill status={appointment.status} /></td><td><div className="table-actions"><button title="Edit appointment" aria-label={`Edit ${appointment.client}`} onClick={() => openEditAppointment(appointment)}><Pencil size={15} /></button><select aria-label={`Change ${appointment.client} status`} value={appointment.status} onChange={(event) => updateStatus(appointment.id, event.target.value as Status)}><option>Pending</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select><button title="Delete appointment" aria-label={`Delete ${appointment.client}`} className="delete-action" onClick={() => deleteAppointment(appointment.id)}><Trash2 size={15} /></button></div></td></tr>)}
            </tbody></table></div>}
          </section>
        </section>}

        {view === 'artists' && <section className="page-content">
          <div className="artists-hero"><div><p className="eyebrow plain-eyebrow">THE PEOPLE BEHIND THE INK</p><h2>Good art starts with <em>good artists.</em></h2><p>Explore each artist’s specialty and use the placement studio to start planning a design.</p></div><div className="artist-hero-mark">✳</div></div>
          <div className="artist-grid">{artists.map((artist) => <article className="artist-card" key={artist.name}><div className={`artist-avatar avatar-${artist.color}`}>{artist.initials}</div><div className="artist-card-top"><span className="artist-status"><span /> {artist.availability}</span><span className="artist-index">ARTIST / 0{artists.indexOf(artist) + 1}</span></div><h3>{artist.name}</h3><p className="artist-specialty">{artist.specialty}</p><p className="artist-description">{artist.description}</p><button className="artist-card-link" onClick={() => { setPlacementArtist(artist.name); setView('studio'); }}>Plan with {artist.name.split(' ')[0]} <ArrowUpRight size={16} /></button></article>)}</div>
          <div className="permission-note"><ShieldCheck size={19} /><p><strong>Project content notice</strong> Artist names and profiles are sample content for this demo. Replace them with approved studio information before publishing.</p></div>
        </section>}

        {view === 'studio' && <section className="page-content">
          <div className="studio-intro"><div><p className="eyebrow plain-eyebrow">DESIGN PLANNING TOOL</p><h2>Find the right spot for <em>your next piece.</em></h2><p>Choose a body region, adjust the approximate tattoo size, and tap or drag the model to explore placement.</p></div><span className="prototype-chip"><Activity size={14} /> 3D INTERACTIVE PREVIEW</span></div>
          <div className="studio-layout">
            <section className="panel canvas-panel"><BodyCanvas3D region={region} size={size} placement={placement3D} onSelect={(placement) => { setRegion(placement.region); setPlacement3D(placement); setSavedPlacement(false); }} /></section>
            <aside className="panel placement-controls"><div className="panel-heading"><div><h3>Placement details</h3><p>Customize your design preview</p></div><span className="step-number">01</span></div>
              <label className="field-label" htmlFor="body-region">Body region</label><select id="body-region" value={region} onChange={(event) => { setRegion(event.target.value); setPlacement3D(null); setSavedPlacement(false); }}>
                {bodyRegions.map((bodyRegion) => <option key={bodyRegion}>{bodyRegion}</option>)}
              </select>
              <div className="field-label-row"><label className="field-label" htmlFor="tattoo-size">Approximate size</label><strong>{size} in</strong></div><input id="tattoo-size" className="range-input" type="range" min="1" max="12" step="1" value={size} onChange={(event) => { setSize(Number(event.target.value)); setSavedPlacement(false); }} /><div className="range-labels"><span>1 inch</span><span>12 inches</span></div>
              <div className="control-divider" />
              <label className="field-label" htmlFor="placement-client">Client name <span className="optional-label">(optional)</span></label><input id="placement-client" className="text-input" placeholder="Enter client name" value={placementClient} onChange={(event) => { setPlacementClient(event.target.value); setSavedPlacement(false); }} />
              <label className="field-label" htmlFor="placement-artist">Assigned artist</label><select id="placement-artist" value={placementArtist} onChange={(event) => { setPlacementArtist(event.target.value); setSavedPlacement(false); }}>{artists.map((artist) => <option key={artist.name}>{artist.name}</option>)}</select>
              <label className="field-label" htmlFor="placement-style">Tattoo style</label><select id="placement-style" value={placementStyle} onChange={(event) => { setPlacementStyle(event.target.value); setSavedPlacement(false); }}><option>Black & Grey</option><option>Fine Line</option><option>Traditional</option><option>Floral</option><option>Geometric</option><option>Custom Design</option></select>
              <div className="placement-summary"><span>PLACEMENT SUMMARY</span><strong>{region}</strong><p>{size}-inch concept · {placementArtist} · {placementStyle}</p>{placement3D && <small>Custom position selected on the model.</small>}</div>
              <button className="primary-button full-button" onClick={() => setSavedPlacement(true)}><Check size={17} /> Save placement summary</button>
              {savedPlacement && <p className="save-confirmation"><Check size={14} /> Summary saved for this session. Add it to an appointment to keep it with a booking.</p>}
              <p className="disclaimer">This generic mannequin is for concept planning only. Final size and placement should be confirmed in person with the tattoo artist.</p>
            </aside>
          </div>
        </section>}

        {view === 'website' && <PublicWebsite onExplore={() => setView('artists')} />}
      </main>

      {showAppointmentForm && <AppointmentModal appointment={editingAppointment} onClose={() => { setShowAppointmentForm(false); setEditingAppointment(null); }} onSave={saveAppointment} />}
    </div>
  );
}

function StatCard({ icon, label, value, note, tone }: { icon: ReactNode; label: string; value: string; note: string; tone: string }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></article>;
}

function EmptyState({ message }: { message: string }) {
  return <div className="empty-state"><CalendarDays size={25} /><strong>{message}</strong><span>Try another filter or add a new appointment.</span></div>;
}

function AppointmentModal({ appointment, onClose, onSave }: { appointment: Appointment | null; onClose: () => void; onSave: (form: HTMLFormElement) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(event.currentTarget);
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="appointment-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-modal-title"><div className="modal-heading"><div><p className="eyebrow plain-eyebrow">STUDIO SCHEDULE</p><h2 id="appointment-modal-title">{appointment ? 'Edit appointment' : 'Create appointment'}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button></div>
    <form onSubmit={submit}><div className="form-grid"><div className="form-field"><label htmlFor="client">Client name *</label><input id="client" name="client" required defaultValue={appointment?.client ?? ''} placeholder="Full name" /></div><div className="form-field"><label htmlFor="email">Email address *</label><input id="email" name="email" type="email" required defaultValue={appointment?.email ?? ''} placeholder="client@email.com" /></div><div className="form-field"><label htmlFor="date">Appointment date *</label><input id="date" name="date" type="date" required defaultValue={appointment?.date ?? ''} /></div><div className="form-field"><label htmlFor="time">Appointment time *</label><input id="time" name="time" type="time" required defaultValue={appointment?.time ?? ''} /></div><div className="form-field"><label htmlFor="artist">Artist</label><select id="artist" name="artist" defaultValue={appointment?.artist ?? 'Alex Morgan'}>{artists.map((artist) => <option key={artist.name}>{artist.name}</option>)}</select></div><div className="form-field"><label htmlFor="style">Tattoo style</label><select id="style" name="style" defaultValue={appointment?.style ?? 'Black & Grey'}><option>Black & Grey</option><option>Fine Line</option><option>Traditional</option><option>Floral</option><option>Geometric</option><option>Custom Design</option></select></div><div className="form-field"><label htmlFor="region">Body placement</label><select id="region" name="region" defaultValue={appointment?.region ?? 'Left forearm'}>{bodyRegions.map((bodyRegion) => <option key={bodyRegion}>{bodyRegion}</option>)}</select></div><div className="form-field"><label htmlFor="size">Approx. size (inches)</label><input id="size" name="size" type="number" min="1" max="24" defaultValue={appointment?.size ?? 4} /></div><div className="form-field"><label htmlFor="status">Booking status</label><select id="status" name="status" defaultValue={appointment?.status ?? 'Pending'}><option>Pending</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></div><div className="form-field form-field-wide"><label htmlFor="notes">Design notes</label><textarea id="notes" name="notes" rows={3} defaultValue={appointment?.notes ?? ''} placeholder="Ideas, references, or details for the consultation..." /></div></div><div className="modal-footer"><span>* Required fields</span><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={16} /> {appointment ? 'Save changes' : 'Create booking'}</button></div></form>
  </section></div>;
}

function PublicWebsite({ onExplore }: { onExplore: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="public-site">
    <nav className="public-navbar"><a href="#public-home" className="public-logo">ByteBites <span>INK</span></a><button className="public-menu-toggle" aria-label="Toggle website navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button><ul className={menuOpen ? 'public-links open' : 'public-links'}><li><a href="#public-home" onClick={() => setMenuOpen(false)}>Home</a></li><li><a href="#public-about" onClick={() => setMenuOpen(false)}>About</a></li><li><a href="#public-artists" onClick={() => setMenuOpen(false)}>Artists</a></li><li><a href="#public-portfolio" onClick={() => setMenuOpen(false)}>Portfolio</a></li><li><a href="#public-contact" onClick={() => setMenuOpen(false)}>Contact</a></li></ul></nav>
    <section id="public-home" className="public-hero"><div className="public-hero-content"><p className="eyebrow">WELCOME TO BYTEBITES INK</p><h2>Your Story.<br /><em>Your Ink.</em></h2><p>Discover creative tattoo designs and talented artists. Explore our work and find inspiration for your next tattoo.</p><button className="public-button" onClick={onExplore}>Explore our artists <ArrowUpRight size={17} /></button></div><div className="public-orbit"><div className="orbit-ring ring-one" /><div className="orbit-ring ring-two" /><div className="orbit-center">✳</div><span className="orbit-caption">ART WITH<br />INTENTION</span></div></section>
    <section id="public-about" className="public-section public-about"><p className="eyebrow plain-eyebrow">A STUDIO BUILT AROUND YOU</p><h2>Every tattoo tells<br />a <em>different story.</em></h2><p>We believe every tattoo tells a story. Our goal is to help clients explore tattoo ideas, connect with artists, and enjoy a simple experience.</p></section>
    <section id="public-artists" className="public-section"><div className="public-section-heading"><div><p className="eyebrow plain-eyebrow">MEET THE CREATORS</p><h2>Our <em>artists.</em></h2></div><button className="quiet-button" onClick={onExplore}>Explore the team <ArrowUpRight size={15} /></button></div><div className="public-artist-grid">{artists.map((artist) => <article className="public-artist-card" key={artist.name}><div className={`artist-avatar avatar-${artist.color}`}>{artist.initials}</div><h3>{artist.name}</h3><p>{artist.specialty}</p></article>)}</div></section>
    <section id="public-portfolio" className="public-section public-portfolio"><p className="eyebrow plain-eyebrow">A FEW DIRECTIONS TO EXPLORE</p><h2>Find your <em>style.</em></h2><div className="public-style-grid">{['Black & Grey', 'Fine Line', 'Traditional', 'Floral', 'Geometric', 'Custom Designs'].map((style, index) => <div className={`public-style style-${index + 1}`} key={style}><span>0{index + 1}</span><strong>{style}</strong></div>)}</div><p className="portfolio-disclaimer">Sample tattoo categories. Actual artwork will be added after receiving permission from the studio.</p></section>
    <section id="public-contact" className="public-contact"><div><p className="eyebrow">LET’S START A CONVERSATION</p><h2>Have an idea?<br /><em>Let’s make it real.</em></h2><p>Appointment requests and verified studio contact information will be added after confirmation.</p></div><div className="contact-coming-soon"><Mail size={22} /><strong>Contact details coming soon</strong><span>Studio information will be added once approved.</span></div></section>
    <footer className="public-footer"><a href="#public-home" className="public-logo">ByteBites <span>INK</span></a><span>© 2026 ByteBites Tattoo Studio · Student Project Demo</span><span className="social-placeholder"><Instagram size={15} /> Social links pending</span></footer>
  </div>;
}

export default App;
