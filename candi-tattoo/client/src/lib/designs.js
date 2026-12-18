// Built-in sample flash designs (original simple line art) so anyone can try the 3D body
// without uploading an image, plus helpers to turn uploads into small PNG data URLs.

const ink = '#1d1d1b';
const svg = (body, vb = '0 0 200 200') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="400" height="400">${body}</svg>`;

const SAMPLES = [
  {
    name: 'Rose',
    svg: svg(`<g fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M100 52c-22 0-38 16-38 36 0 22 18 36 38 36s38-14 38-36c0-20-16-36-38-36z" fill="#e9a3b0"/>
      <path d="M100 66c-12 0-20 9-20 20s9 20 20 20 20-9 20-20"/><path d="M100 78c-5 0-8 4-8 8s4 8 8 8"/>
      <path d="M100 124v58"/><path d="M100 150c-14-14-34-14-42-6 10 10 28 14 42 6z" fill="#7d9a83"/>
      <path d="M100 162c14-12 32-12 40-4-10 9-26 12-40 4z" fill="#7d9a83"/></g>`),
  },
  {
    name: 'Crescent moon',
    svg: svg(`<g stroke="${ink}" stroke-width="5" stroke-linejoin="round">
      <path d="M128 30a74 74 0 1 0 0 140 60 60 0 1 1 0-140z" fill="#e8c766"/>
      <path d="M150 70l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="${ink}"/>
      <circle cx="160" cy="130" r="4" fill="${ink}"/></g>`),
  },
  {
    name: 'Fine line butterfly',
    svg: svg(`<g fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M100 60v90"/><path d="M100 60l-12-22M100 60l12-22"/>
      <path d="M98 80c-30-40-78-30-70 6 6 26 44 26 70 6z" fill="#f4c9d0"/>
      <path d="M102 80c30-40 78-30 70 6-6 26-44 26-70 6z" fill="#f4c9d0"/>
      <path d="M98 100c-26 4-46 24-34 42 12 16 30 0 34-30z" fill="#e9a3b0"/>
      <path d="M102 100c26 4 46 24 34 42-12 16-30 0-34-30z" fill="#e9a3b0"/></g>`),
  },
  {
    name: 'Script word',
    svg: svg(`<text x="100" y="62" text-anchor="middle" font-family="Brush Script MT, cursive" font-size="54" fill="${ink}">dream</text>`, '0 0 200 80'),
  },
  {
    name: 'Sun',
    svg: svg(`<g stroke="${ink}" stroke-width="5" stroke-linecap="round">
      <circle cx="100" cy="100" r="34" fill="#e8c766"/>
      ${Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        const r1 = 46, r2 = i % 2 ? 66 : 80;
        return `<line x1="${100 + r1 * Math.cos(a)}" y1="${100 + r1 * Math.sin(a)}" x2="${100 + r2 * Math.cos(a)}" y2="${100 + r2 * Math.sin(a)}"/>`;
      }).join('')}</g>`),
  },
  {
    name: 'Botanical sprig',
    svg: svg(`<g fill="#7d9a83" stroke="${ink}" stroke-width="4" stroke-linejoin="round">
      <path d="M100 185C100 120 100 70 100 15" fill="none"/>
      ${[40, 70, 100, 130].map((y, i) => `<path d="M100 ${y + 20}c-${30 - i * 3}-6-${40 - i * 4}-24-${36 - i * 3}-34 14 2 32 14 36 34z"/><path d="M100 ${y + 10}c${30 - i * 3}-6 ${40 - i * 4}-24 ${36 - i * 3}-34-14 2-32 14-36 34z"/>`).join('')}</g>`),
  },
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });
}

// Draw an image onto a canvas no larger than maxSize and return a PNG data URL (keeps transparency).
async function toPngDataUrl(src, maxSize = 768) {
  const img = await loadImage(src);
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL('image/png');
  // Photos as PNG can be big; fall back to JPEG for very large ones.
  if (url.length > 1_500_000) url = canvas.toDataURL('image/jpeg', 0.85);
  return url;
}

let sampleCache;
export async function getSampleDesigns() {
  if (!sampleCache) {
    sampleCache = Promise.all(
      SAMPLES.map(async (s, i) => ({
        id: `sample-${i}`,
        name: s.name,
        image: await toPngDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}`, 400),
      }))
    );
  }
  return sampleCache;
}

export async function fileToDesign(file) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (PNG, JPG, WEBP)');
  if (file.size > 15 * 1024 * 1024) throw new Error('That image is over 15 MB');
  const objectUrl = URL.createObjectURL(file);
  try {
    return {
      id: `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'My design',
      image: await toPngDataUrl(objectUrl),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
