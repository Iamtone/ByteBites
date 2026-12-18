import * as THREE from 'three';

// A simple, original human mannequin built from smooth primitives.
// Each body part is its own mesh with a readable name so placements can say
// "Left forearm" etc. The person's left side is +X (the mannequin faces the camera, +Z).

const SEG = { radial: 40, cap: 12, height: 10 };
const Y = new THREE.Vector3(0, 1, 0);

function limb(name, a, b, radius, material) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const dir = end.clone().sub(start);
  const len = dir.length();
  const geo = new THREE.CapsuleGeometry(radius, len, SEG.cap, SEG.radial, SEG.height);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(Y, dir.normalize());
  mesh.name = name;
  return mesh;
}

function blob(name, pos, radius, scale, material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material);
  mesh.position.set(...pos);
  mesh.scale.set(...scale);
  mesh.name = name;
  return mesh;
}

// Tapered limb (thigh/calf/forearm): a lathe profile so it narrows naturally.
function taperedLimb(name, a, b, r1, r2, material) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const dir = end.clone().sub(start);
  const len = dir.length();
  const pts = [];
  const steps = 16;
  // profile from the bottom (end) to the top (start): rounded cap, tapered body, rounded cap
  for (let i = 0; i <= 6; i++) {
    const t = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(t) * r2, -len / 2 - Math.cos(t) * r2 * 0.6));
  }
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    const ease = u * u * (3 - 2 * u);
    pts.push(new THREE.Vector2(r2 + (r1 - r2) * ease, -len / 2 + u * len));
  }
  for (let i = 0; i <= 6; i++) {
    const t = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(t) * r1, len / 2 + Math.sin(t) * r1 * 0.6));
  }
  const geo = new THREE.LatheGeometry(pts, SEG.radial);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  // lathe axis is +Y pointing from end to start, so align +Y with (start - end)
  mesh.quaternion.setFromUnitVectors(Y, start.clone().sub(end).normalize());
  mesh.name = name;
  return mesh;
}

function torso(material) {
  // [radius, height] from the hips up to the base of the neck
  const profile = [
    [0.0, 0.8], [0.09, 0.805], [0.14, 0.83], [0.165, 0.88], [0.172, 0.94], [0.163, 1.0],
    [0.148, 1.06], [0.142, 1.11], [0.15, 1.17], [0.165, 1.24], [0.178, 1.31], [0.183, 1.36],
    [0.172, 1.405], [0.14, 1.44], [0.09, 1.465], [0.05, 1.475], [0.0, 1.478],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(profile, 64);
  geo.scale(1, 1, 0.6);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Torso';
  return mesh;
}

export function buildMannequin() {
  const material = new THREE.MeshStandardMaterial({ color: 0xd8cfc6, roughness: 0.65, metalness: 0.0 });
  const group = new THREE.Group();
  const parts = [torso(material)];

  parts.push(blob('Head', [0, 1.635, 0.005], 0.1, [0.86, 1.08, 0.97], material));
  parts.push(limb('Neck', [0, 1.45, 0], [0, 1.56, 0.005], 0.047, material));

  for (const side of [1, -1]) {
    const S = side === 1 ? 'Left' : 'Right';
    const x = (v) => v * side;
    parts.push(blob(`${S} shoulder`, [x(0.185), 1.385, 0], 0.062, [1, 0.95, 0.9], material));
    parts.push(taperedLimb(`${S} upper arm`, [x(0.2), 1.38, 0], [x(0.275), 1.12, 0.0], 0.05, 0.04, material));
    parts.push(taperedLimb(`${S} forearm`, [x(0.278), 1.12, 0.0], [x(0.335), 0.885, 0.03], 0.039, 0.028, material));
    parts.push(blob(`${S} hand`, [x(0.348), 0.81, 0.035], 0.058, [0.42, 1.0, 0.78], material));
    parts.push(taperedLimb(`${S} thigh`, [x(0.092), 0.9, 0.0], [x(0.1), 0.5, 0.01], 0.078, 0.052, material));
    parts.push(taperedLimb(`${S} calf`, [x(0.1), 0.5, 0.01], [x(0.108), 0.1, -0.005], 0.05, 0.034, material));
    parts.push(limb(`${S} foot`, [x(0.11), 0.045, -0.03], [x(0.118), 0.035, 0.13], 0.038, material));
  }

  parts.forEach((p) => {
    p.castShadow = true;
    p.userData.bodyPart = true;
    group.add(p);
  });
  return { group, parts };
}

// Friendlier label for where a design sits, using the hit position on big parts.
export function placementLabel(part, point, normal) {
  if (part === 'Torso') {
    const [, y] = point;
    const back = normal[2] < -0.25;
    const side = Math.abs(normal[0]) > 0.75;
    if (side) return `${point[0] > 0 ? 'Left' : 'Right'} side / ribs`;
    // Which side of the body (the person's own left/right), when clearly off-centre.
    const sideOf = Math.abs(point[0]) > 0.05 ? (point[0] > 0 ? ' (left side)' : ' (right side)') : '';
    if (y > 1.22) return (back ? 'Upper back' : 'Chest') + sideOf;
    if (y > 1.0) return (back ? 'Mid back' : 'Stomach') + sideOf;
    return (back ? 'Lower back' : 'Hip / pelvis') + sideOf;
  }
  if (part === 'Head') return normal[2] < -0.3 ? 'Back of head' : 'Head / face';
  if (part === 'Neck') return normal[2] < -0.3 ? 'Back of neck' : 'Neck (front)';
  if (part.endsWith('upper arm') || part.endsWith('forearm') || part.endsWith('thigh') || part.endsWith('calf')) {
    const inner = Math.abs(normal[2]) < 0.5 && Math.sign(normal[0]) !== Math.sign(point[0]);
    const facing = normal[2] < -0.5 ? ' (back)' : inner ? ' (inner)' : '';
    return part + facing;
  }
  return part;
}

// Ready-made spots, for people who can't (or prefer not to) click on the 3D body.
// Each one shoots a ray from `from` in direction `dir` at one body part.
export const PRESET_SPOTS = [
  { label: 'Chest (left side)', part: 'Torso', from: [0.08, 1.3, 1], dir: [0, 0, -1] },
  { label: 'Chest (right side)', part: 'Torso', from: [-0.08, 1.3, 1], dir: [0, 0, -1] },
  { label: 'Stomach', part: 'Torso', from: [0, 1.05, 1], dir: [0, 0, -1] },
  { label: 'Upper back', part: 'Torso', from: [0, 1.3, -1], dir: [0, 0, 1] },
  { label: 'Lower back', part: 'Torso', from: [0, 0.95, -1], dir: [0, 0, 1] },
  { label: 'Left ribs', part: 'Torso', from: [1, 1.15, 0], dir: [-1, 0, 0] },
  { label: 'Right ribs', part: 'Torso', from: [-1, 1.15, 0], dir: [1, 0, 0] },
  { label: 'Back of neck', part: 'Neck', from: [0, 1.5, -1], dir: [0, 0, 1] },
  { label: 'Left upper arm (outer)', part: 'Left upper arm', from: [1, 1.25, 0], dir: [-1, 0, 0] },
  { label: 'Right upper arm (outer)', part: 'Right upper arm', from: [-1, 1.25, 0], dir: [1, 0, 0] },
  { label: 'Left forearm (front)', part: 'Left forearm', from: [0.307, 1.0, 1], dir: [0, 0, -1] },
  { label: 'Right forearm (front)', part: 'Right forearm', from: [-0.307, 1.0, 1], dir: [0, 0, -1] },
  { label: 'Left thigh (front)', part: 'Left thigh', from: [0.096, 0.7, 1], dir: [0, 0, -1] },
  { label: 'Right thigh (front)', part: 'Right thigh', from: [-0.096, 0.7, 1], dir: [0, 0, -1] },
  { label: 'Left calf (back)', part: 'Left calf', from: [0.104, 0.3, -1], dir: [0, 0, 1] },
  { label: 'Right calf (back)', part: 'Right calf', from: [-0.104, 0.3, -1], dir: [0, 0, 1] },
];
