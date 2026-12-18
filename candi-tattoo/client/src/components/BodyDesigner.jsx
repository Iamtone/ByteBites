import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { buildMannequin, placementLabel } from '../lib/mannequin.js';

const EMPTY = [];
const VIEWS = {
  Front: [0, 1.0, 3.0],
  Back: [0, 1.0, -3.0],
  Left: [3.0, 1.0, 0],
  Right: [-3.0, 1.0, 0],
};

/**
 * The 3D body. In edit mode, clicking the body places the active design there.
 * In read-only mode (Candi's view, or a customer looking back at a booking) it just shows placements.
 *
 * props:
 *  designs:      [{ id, name, image(dataURL) }]
 *  placements:   [{ designId, part, point[3], normal[3], size, rotation, note }]
 *  onChange:     (placements) => void        (edit mode)
 *  activeDesignId, selected, onSelect        (edit mode)
 *  readOnly:     boolean
 *  height:       css height
 */
export default function BodyDesigner({
  designs = EMPTY,
  placements = EMPTY,
  onChange,
  activeDesignId,
  selected = -1,
  onSelect,
  readOnly = false,
  height = 520,
  moveIndex = -1,
  onMoved,
  apiRef,
}) {
  const mountRef = useRef(null);
  const ctx = useRef(null); // three.js objects that live for the component lifetime
  const latest = useRef({}); // latest props for event handlers
  latest.current = { designs, placements, onChange, activeDesignId, onSelect, readOnly, moveIndex, onMoved };
  const [hint, setHint] = useState('');
  const [webglError, setWebglError] = useState(false);

  // ---------- one-time scene setup ----------
  useEffect(() => {
    const mount = mountRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      setWebglError(true);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50);
    camera.position.set(...VIEWS.Front);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.88, 0);
    controls.enableDamping = true;
    controls.minDistance = 0.5;
    controls.maxDistance = 4.5;
    controls.maxPolarAngle = Math.PI * 0.95;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xfff7ef, 0x4a5d4f, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1.5, 3, 2.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xf4c9d0, 0.8);
    rim.position.set(-2, 2, -2.5);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 64),
      new THREE.MeshStandardMaterial({ color: 0x8a8d8f, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const { group, parts } = buildMannequin();
    scene.add(group);
    scene.updateMatrixWorld(true);
    const partsByName = Object.fromEntries(parts.map((p) => [p.name, p]));

    const decalGroup = new THREE.Group();
    scene.add(decalGroup);
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.012, 0.02, 32),
      new THREE.MeshBasicMaterial({ color: 0xe8c766, side: THREE.DoubleSide, depthTest: false })
    );
    marker.renderOrder = 10;
    marker.visible = false;
    scene.add(marker);

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // Click (not drag) on the body: select a design or place the active one.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down = null;
    const onDown = (e) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const L = latest.current;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects([...decalGroup.children, ...parts], false);
      if (!hits.length) return;
      const hit = hits[0];
      if (hit.object.userData.placementIndex !== undefined && !(L.moveIndex >= 0)) {
        L.onSelect?.(hit.object.userData.placementIndex);
        return;
      }
      if (L.readOnly) return;
      // When moving, ignore hits on the tattoo itself and use the body underneath.
      const bodyHit = hits.find((h) => h.object.userData.bodyPart);
      if (L.moveIndex >= 0 && bodyHit) {
        const n = bodyHit.face.normal.clone().transformDirection(bodyHit.object.matrixWorld).normalize();
        const r = (v) => v.toArray().map((x) => Math.round(x * 10000) / 10000);
        L.onChange?.(L.placements.map((p, j) => (j === L.moveIndex ? { ...p, part: bodyHit.object.name, point: r(bodyHit.point), normal: r(n) } : p)));
        L.onMoved?.();
        return;
      }
      if (!L.activeDesignId) {
        setHint('Pick or upload a design first, then click on the body.');
        return;
      }
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      const round = (v) => v.toArray().map((n) => Math.round(n * 10000) / 10000);
      const next = [
        ...L.placements,
        {
          designId: L.activeDesignId,
          part: hit.object.name,
          point: round(hit.point),
          normal: round(normal),
          size: 0.12,
          rotation: 0,
          note: '',
        },
      ];
      L.onChange?.(next);
      L.onSelect?.(next.length - 1);
      setHint('');
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    let raf;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();

    ctx.current = { renderer, scene, camera, controls, partsByName, decalGroup, marker, textures: new Map() };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) [].concat(o.material).forEach((m) => m.dispose());
      });
      ctx.current?.textures.forEach((t) => t.then?.((tx) => tx.dispose()));
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      ctx.current = null;
    };
  }, []);

  // ---------- rebuild the tattoo decals whenever designs/placements change ----------
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    let cancelled = false;

    const textureFor = (design) => {
      const cacheKey = design.id + ':' + design.image.length;
      if (!c.textures.has(cacheKey)) {
        c.textures.set(
          cacheKey,
          new Promise((resolve) => {
            new THREE.TextureLoader().load(design.image, (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 4;
              resolve(tex);
            }, undefined, () => resolve(null));
          })
        );
      }
      return c.textures.get(cacheKey);
    };

    (async () => {
      const built = [];
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        const design = designs.find((d) => d.id === p.designId);
        const mesh = c.partsByName[p.part];
        if (!design || !mesh) continue;
        const tex = await textureFor(design);
        if (!tex || cancelled) continue;
        const aspect = tex.image.height / tex.image.width || 1;
        const pos = new THREE.Vector3(...p.point);
        const n = new THREE.Vector3(...p.normal);
        const helper = new THREE.Object3D();
        helper.position.copy(pos);
        helper.lookAt(pos.clone().add(n));
        helper.rotateZ(p.rotation || 0);
        const depth = THREE.MathUtils.clamp(p.size * 0.7, 0.06, 0.14);
        const geo = new DecalGeometry(mesh, pos, helper.rotation, new THREE.Vector3(p.size, p.size * aspect, depth));
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          roughness: 0.6,
        });
        const decal = new THREE.Mesh(geo, mat);
        decal.userData.placementIndex = i;
        decal.renderOrder = 2 + i;
        built.push(decal);
      }
      if (cancelled) {
        built.forEach((d) => { d.geometry.dispose(); d.material.dispose(); });
        return;
      }
      c.decalGroup.children.slice().forEach((d) => {
        c.decalGroup.remove(d);
        d.geometry.dispose();
        d.material.dispose();
      });
      built.forEach((d) => c.decalGroup.add(d));
    })();

    return () => {
      cancelled = true;
    };
  }, [designs, placements]);

  // ---------- selection marker ----------
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const p = placements[selected];
    if (!p) {
      c.marker.visible = false;
      return;
    }
    const pos = new THREE.Vector3(...p.point);
    const n = new THREE.Vector3(...p.normal);
    c.marker.position.copy(pos).addScaledVector(n, 0.003);
    c.marker.lookAt(pos.clone().add(n));
    c.marker.visible = true;
  }, [placements, selected]);

  // Lets the parent place a design on a named spot (see PRESET_SPOTS) without clicking.
  useImperativeHandle(apiRef, () => ({
    placementAt(spot) {
      const c = ctx.current;
      const mesh = c?.partsByName[spot.part];
      if (!mesh) return null;
      const rc = new THREE.Raycaster(new THREE.Vector3(...spot.from), new THREE.Vector3(...spot.dir).normalize());
      const hit = rc.intersectObject(mesh, false)[0];
      if (!hit) return null;
      const n = hit.face.normal.clone().transformDirection(mesh.matrixWorld).normalize();
      const r = (v) => v.toArray().map((x) => Math.round(x * 10000) / 10000);
      // Turn the camera to face the new spot.
      c.controls.target.set(0, 0.88, 0);
      c.camera.position.set(spot.dir[0] * -3, 1.0, spot.dir[2] * -3 || 0.0001);
      c.controls.update();
      return { part: mesh.name, point: r(hit.point), normal: r(n) };
    },
  }));

  const setView = (name) => {
    const c = ctx.current;
    if (!c) return;
    c.camera.position.set(...VIEWS[name]);
    c.controls.target.set(0, 0.88, 0);
    c.controls.update();
  };

  const focusSelected = () => {
    const c = ctx.current;
    const p = placements[selected];
    if (!c || !p) return;
    const pos = new THREE.Vector3(...p.point);
    const n = new THREE.Vector3(...p.normal);
    c.controls.target.copy(pos);
    c.camera.position.copy(pos).addScaledVector(n, 0.9);
    c.controls.update();
  };

  if (webglError) {
    return (
      <div className="body3d body3d--error" style={{ '--h': `${height}px` }}>
        Your browser could not start 3D graphics (WebGL). Try another browser, or describe your placement in the notes.
      </div>
    );
  }

  return (
    <div className="body3d" style={{ '--h': `${height}px` }}>
      <div
        ref={mountRef}
        className="body3d__canvas"
        role="img"
        aria-label={`3D body model with ${placements.length} tattoo placement${placements.length === 1 ? '' : 's'}. The list next to it describes each placement.`}
      />
      <div className="body3d__views">
        {Object.keys(VIEWS).map((v) => (
          <button type="button" key={v} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
        {selected >= 0 && placements[selected] && (
          <button type="button" onClick={focusSelected}>
            Zoom to selected
          </button>
        )}
      </div>
      <div className="body3d__help">
        {hint ||
          (moveIndex >= 0
            ? 'Click the new spot on the body for this design.'
            : readOnly
            ? 'Drag to turn the body, scroll or pinch to zoom.'
            : 'Drag to turn the body. Click on the body to place the selected design.')}
      </div>
    </div>
  );
}

export { placementLabel };
