import { cookies } from 'next/headers';
import { ArrowLeft, ArrowUpRight, ShieldCheck, UserRound } from 'lucide-react';
import { isPortalRole, readSession, sessionCookie } from './portal-session';
import StudioPortal from './StudioPortal';

export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string; error?: string }>;
}) {
  const { portal, error } = await searchParams;
  const role = await readSession((await cookies()).get(sessionCookie)?.value);

  if (role && role === portal) {
    return (
      <StudioPortal
        staff={role === 'employee'}
        storageKey="bytebites-demo-login-v1"
        otherPortalHref={role === 'employee' ? '/?portal=customer' : '/?portal=employee'}
      />
    );
  }

  return (
    <main className="portal-entry">
      <a className="brand" href="/">
        <span className="brandmark">b<span>✳</span></span>
        <div>bytebites<small>TATTOO STUDIO</small></div>
      </a>
      {isPortalRole(portal) ? (
        <>
          <section className="portal-welcome">
            <a className="textlink portal-link" href="/"><ArrowLeft size={15} /> All login options</a>
            <h1>{portal === 'employee' ? 'Employee login' : 'Customer login'}</h1>
            <p>Enter your ByteBites demo username and password.</p>
          </section>
          <form className="card portal-option portal-login-form" action="/api/portal-login" method="post">
            <input type="hidden" name="role" value={portal} />
            {error === '1' && <p className="portal-error" role="alert">Username or password is incorrect for this portal.</p>}
            <label>Username<input name="username" autoComplete="username" required autoCapitalize="none" /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="primary" type="submit">Log in <ArrowUpRight size={17} /></button>
          </form>
        </>
      ) : (
        <>
          <section className="portal-welcome">
            <p className="eyebrow">WELCOME TO BYTEBITES</p>
            <h1>Your studio, your way.</h1>
            <p>Choose a portal to open your ByteBites dashboard.</p>
          </section>
          <div className="portal-options">
            <section className="card portal-option">
              <span className="iconbox"><UserRound size={21} /></span>
              <h2>Customer login</h2>
              <p>Explore tattoo placement, complete paperwork, and request an appointment.</p>
              <a className="primary portal-link" href="/?portal=customer">Customer login <ArrowUpRight size={17} /></a>
            </section>
            <section className="card portal-option">
              <span className="iconbox"><ShieldCheck size={21} /></span>
              <h2>Employee login</h2>
              <p>Review sample IDs, appointment requests, and client records.</p>
              <a className="secondary portal-link" href="/?portal=employee">Employee login <ArrowUpRight size={17} /></a>
            </section>
          </div>
        </>
      )}
      <p className="portal-demo-note">Prototype · Use fictional data only. Demo records stay in this browser.</p>
    </main>
  );
}
