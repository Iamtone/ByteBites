import { useEffect, useMemo, useRef, useState } from 'react';
import BodyDesigner from './BodyDesigner.jsx';
import { placementLabel, PRESET_SPOTS } from '../lib/mannequin.js';
import { fileToDesign, getSampleDesigns } from '../lib/designs.js';

/**
 * Edit mode: pick/upload designs, click the 3D body to place them, then size/rotate/annotate each one.
 * value = { designs, placements }   (designs only holds the ones actually used or uploaded)
 */
export default function DesignStudio({ value, onChange }) {
  const [samples, setSamples] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [selected, setSelected] = useState(-1);
  const [moving, setMoving] = useState(-1);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const bodyRef = useRef(null);

  useEffect(() => {
    getSampleDesigns().then(setSamples).catch(() => {});
  }, []);

  const uploads = value.designs.filter((d) => !d.id.startsWith('sample-'));
  const palette = [...uploads, ...samples];
  // Designs the 3D body needs to draw: everything chosen so far plus samples.
  const allDesigns = useMemo(
    () => [...value.designs, ...samples.filter((s) => !value.designs.some((d) => d.id === s.id))],
    [value.designs, samples]
  );

  const commit = (placements, designs = value.designs) => {
    if (placements.length > 15) {
      setError('That’s the most placements one booking can hold (15).');
      return;
    }
    // Keep uploads always; keep samples only when they are placed somewhere.
    const used = new Set(placements.map((p) => p.designId));
    const keep = [...designs, ...samples.filter((s) => used.has(s.id) && !designs.some((d) => d.id === s.id))]
      .filter((d) => !d.id.startsWith('sample-') || used.has(d.id));
    onChange({ designs: keep, placements });
  };

  const upload = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    setError('');
    if (uploads.length + files.length > 4) {
      setError('You can upload up to 4 of your own designs per booking.');
      return;
    }
    try {
      const added = [];
      for (const f of files) added.push(await fileToDesign(f));
      onChange({ ...value, designs: [...value.designs, ...added] });
      if (added[0]) setActiveId(added[0].id);
    } catch (err) {
      setError(err.message);
    }
  };

  const removeUpload = (id) => {
    const placements = value.placements.filter((p) => p.designId !== id);
    commit(placements, value.designs.filter((d) => d.id !== id));
    if (activeId === id) setActiveId(null);
    setSelected(-1);
  };

  const update = (i, patch) => {
    commit(value.placements.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  };
  const remove = (i) => {
    commit(value.placements.filter((_, j) => j !== i));
    setSelected(-1);
    setMoving(-1);
  };
  const duplicate = (i) => {
    const p = value.placements[i];
    if (value.placements.length >= 15) return setError('That’s the most placements one booking can hold.');
    commit([...value.placements, { ...p }]);
    setSelected(value.placements.length);
    setMoving(value.placements.length);
  };

  // Keyboard / no-mouse alternative to clicking the body.
  const placeOnSpot = (label) => {
    const spot = PRESET_SPOTS.find((s) => s.label === label);
    if (!spot) return;
    setError('');
    if (moving >= 0) {
      const at = bodyRef.current?.placementAt(spot);
      if (at) commit(value.placements.map((p, j) => (j === moving ? { ...p, ...at } : p)));
      setMoving(-1);
      return;
    }
    if (!activeId) return setError('Choose a design first.');
    const at = bodyRef.current?.placementAt(spot);
    if (!at) return;
    const next = [...value.placements, { designId: activeId, ...at, size: 0.12, rotation: 0, note: '' }];
    commit(next);
    if (next.length <= 15) setSelected(next.length - 1);
  };

  const sel = value.placements[selected];
  const designName = (id) => allDesigns.find((d) => d.id === id)?.name || 'Design';

  return (
    <div className="studio">
      <aside className="studio__palette">
        <h3>1. Choose a design</h3>
        <button type="button" className="btn btn--pink btn--block" onClick={() => fileRef.current.click()}>
          Upload your own image
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={upload} />
        <p className="hint">PNG with a transparent background looks best.</p>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="palette">
          {palette.map((d) => (
            <div key={d.id} className={`swatch ${activeId === d.id ? 'swatch--active' : ''}`}>
              <button type="button" onClick={() => setActiveId(d.id)} title={d.name}>
                <img src={d.image} alt={d.name} />
                <span>{d.name}</span>
              </button>
              {!d.id.startsWith('sample-') && (
                <button type="button" className="swatch__x" onClick={() => removeUpload(d.id)} aria-label={`Remove ${d.name}`}>×</button>
              )}
            </div>
          ))}
        </div>
      </aside>

      <div className="studio__stage">
        <h3>2. Click the body to place it {activeId && <span className="pill">Placing: {designName(activeId)}</span>}</h3>
        <BodyDesigner
          designs={allDesigns}
          placements={value.placements}
          onChange={commit}
          activeDesignId={activeId}
          selected={selected}
          onSelect={(i) => {
            setSelected(i);
            setMoving(-1);
          }}
          height={600}
          moveIndex={moving}
          onMoved={() => setMoving(-1)}
          apiRef={bodyRef}
        />
        <label className="spotpicker">
          {moving >= 0 ? 'Or move it to:' : 'Or place it on:'}
          <select value="" onChange={(e) => placeOnSpot(e.target.value)}>
            <option value="">Choose a spot…</option>
            {PRESET_SPOTS.map((s) => <option key={s.label}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <aside className="studio__panel">
        <h3>3. Adjust</h3>
        {!value.placements.length && <p className="muted small">Nothing placed yet. This step is optional, but it really helps Candi picture your tattoo.</p>}
        <ul className="placements">
          {value.placements.map((p, i) => (
            <li key={i} className={i === selected ? 'is-selected' : ''}>
              <button type="button" className="linklike" aria-pressed={i === selected} onClick={() => { setSelected(i); setMoving(-1); }}>
                {designName(p.designId)} <span className="muted">on {placementLabel(p.part, p.point, p.normal)}</span>
              </button>
            </li>
          ))}
        </ul>
        {sel && (
          <div className="adjust">
            <label>
              Size <span className="muted">about {Math.round(sel.size * 100 / 2.54 * 10) / 10} in / {Math.round(sel.size * 100)} cm wide</span>
              <input type="range" min="0.03" max="0.45" step="0.005" value={sel.size} onChange={(e) => update(selected, { size: Number(e.target.value) })} />
            </label>
            <label>
              Rotate
              <input type="range" min={-Math.PI} max={Math.PI} step="0.02" value={sel.rotation} onChange={(e) => update(selected, { rotation: Number(e.target.value) })} />
            </label>
            <label>
              Note for Candi (optional)
              <input value={sel.note} maxLength={200} onChange={(e) => update(selected, { note: e.target.value })} placeholder="e.g. a bit smaller, wrap around the arm" />
            </label>
            <div className="btnrow">
              <button type="button" className={`btn btn--small ${moving === selected ? 'btn--mustard' : 'btn--ghost-dark'}`} onClick={() => setMoving(moving === selected ? -1 : selected)}>
                {moving === selected ? 'Now click the new spot…' : 'Move'}
              </button>
              <button type="button" className="btn btn--ghost-dark btn--small" onClick={() => duplicate(selected)}>Copy</button>
              <button type="button" className="btn btn--ghost-dark btn--small" onClick={() => remove(selected)}>Remove</button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
