import { useState } from 'react';
import BodyDesigner from './BodyDesigner.jsx';
import { placementLabel } from '../lib/mannequin.js';

// Read-only 3D view of a booking's design placements, with a list of each placement.
export default function BookingViewer({ designData, height = 460 }) {
  const [selected, setSelected] = useState(-1);
  const designs = designData?.designs || [];
  const placements = designData?.placements || [];
  if (!placements.length && !designs.length) {
    return <p className="muted">No 3D placement was added to this booking.</p>;
  }
  return (
    <div className="viewer">
      <BodyDesigner designs={designs} placements={placements} readOnly selected={selected} onSelect={setSelected} height={height} />
      <div>
        <h4>Placements</h4>
        <ol className="placements">
          {placements.map((p, i) => {
            const d = designs.find((x) => x.id === p.designId);
            return (
              <li key={i} className={i === selected ? 'is-selected' : ''}>
                <button type="button" className="linklike" aria-pressed={i === selected} onClick={() => setSelected(i)}>
                  <strong>{d?.name || 'Design'}</strong> on {placementLabel(p.part, p.point, p.normal)}
                </button>
                <div className="muted small">About {Math.round(p.size * 100)} cm wide</div>
                {p.note && <div className="small">“{p.note}”</div>}
              </li>
            );
          })}
        </ol>
        {!!designs.length && (
          <>
            <h4>Design images</h4>
            <div className="thumbs">
              {designs.map((d) => (
                <a key={d.id} href={d.image} download={`${d.name}.png`} title={`Download ${d.name}`}>
                  <img src={d.image} alt={d.name} />
                </a>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
