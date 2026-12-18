import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSampleDesigns } from '../lib/designs.js';
import { useTitle } from '../lib/useTitle.js';
import { useAuth } from '../lib/auth.jsx';

const STYLES = [
  { name: 'Fine line', text: 'Delicate, detailed linework that ages gracefully.' },
  { name: 'Botanical', text: 'Florals, leaves and sprigs drawn to follow your body.' },
  { name: 'Custom pieces', text: 'Your idea, drawn from scratch just for you.' },
  { name: 'Flash', text: 'Ready-to-go designs from Candi’s flash sheets.' },
];

export default function Home() {
  const [flash, setFlash] = useState([]);
  useTitle('');
  const { role } = useAuth();
  useEffect(() => {
    getSampleDesigns().then(setFlash).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero">
        <div className="hero__inner">
          <p className="eyebrow eyebrow--pink">Tattoo artist</p>
          <h1 className="hero__title">Candi</h1>
          <p className="hero__lead">
            Custom tattoos, drawn for you. Book online, show Candi exactly where you want your piece on a 3D body,
            and she’ll take it from there.
          </p>
          <div className="hero__cta">
            <Link to="/book" className="btn btn--mustard">Book an appointment</Link>
            {role === 'customer' ? (
              <Link to="/account" className="btn btn--ghost">My account & ID</Link>
            ) : role === 'staff' ? (
              <Link to="/staff" className="btn btn--ghost">Open dashboard</Link>
            ) : (
              <Link to="/register" className="btn btn--ghost">Get your customer ID</Link>
            )}
          </div>
        </div>
        <div className="hero__art" aria-hidden="true">
          {flash.slice(0, 3).map((d) => <img key={d.id} src={d.image} alt="" />)}
        </div>
      </section>

      <section className="section">
        <h2>How booking works</h2>
        <div className="steps">
          <div className="step"><span>1</span><h3>Get your customer ID</h3><p>Create a free account once. You get an ID like <strong>CT-48213</strong> that you use every time you book.</p></div>
          <div className="step"><span>2</span><h3>Place your design in 3D</h3><p>Upload your idea or pick a flash design and put it right on the 3D body: arm, back, ribs, anywhere.</p></div>
          <div className="step"><span>3</span><h3>Candi confirms</h3><p>Pick a time. Candi reviews your idea and placement, then confirms your appointment.</p></div>
        </div>
      </section>

      <section className="section section--sage">
        <h2>What Candi tattoos</h2>
        <div className="grid4">
          {STYLES.map((s) => (
            <div className="tile" key={s.name}><h3>{s.name}</h3><p>{s.text}</p></div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Flash available now</h2>
        <p className="muted">Any of these can be placed on the 3D body when you book.</p>
        <div className="flash">
          {flash.map((d) => (
            <figure key={d.id}><img src={d.image} alt={d.name} /><figcaption>{d.name}</figcaption></figure>
          ))}
        </div>
      </section>

      <section className="section about">
        <div>
          <h2>About Candi</h2>
          <p>
            Candi is a tattoo artist who loves soft linework, botanicals and pieces that feel personal. Every tattoo starts
            with a conversation about you, your idea, and how it will sit on your body.
          </p>
          <p className="muted small">(Placeholder bio. Candi can send her own words and photos to put here.)</p>
        </div>
        <div className="card">
          <h3>Studio hours</h3>
          <p>Tuesday to Saturday<br />11:00 am to 7:00 pm<br />By appointment only</p>
          <Link to="/book" className="btn btn--primary">Book now</Link>
        </div>
      </section>
    </>
  );
}
