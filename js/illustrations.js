/**
 * Built-in illustration pack for the lesson plan and slide deck.
 *
 * Illustrations are plain SVG strings painted with theme colors. They are
 * shown as SVG data URIs in the UI and rasterized to PNG only at export time
 * (PptxGenJS / docx embed raster images most reliably). Nothing is fetched
 * from the network, so the pack also works in the standalone build.
 */

const FALLBACK_COLORS = {
  primary: '#0038A8',
  accent: '#FCD116',
  highlight: '#CE1126',
  ink: '#1F2933',
  paper: '#FFFFFF',
  muted: '#5F6B7A',
  soft: '#E8EEF9',
};

export const ILLUSTRATIONS = {
  book: `
<rect x="14" y="24" width="92" height="72" rx="10" fill="{paper}" stroke="{ink}" stroke-width="4"/>
<path d="M60 28v64" stroke="{ink}" stroke-width="4"/>
<rect x="22" y="34" width="30" height="18" rx="3" fill="{primary}"/>
<rect x="68" y="34" width="30" height="18" rx="3" fill="{accent}"/>
<rect x="22" y="60" width="30" height="8" rx="3" fill="{soft}"/>
<rect x="68" y="60" width="30" height="8" rx="3" fill="{soft}"/>
<rect x="22" y="74" width="30" height="8" rx="3" fill="{soft}"/>
<rect x="68" y="74" width="30" height="8" rx="3" fill="{soft}"/>`,
  pencil: `
<g transform="rotate(40 60 60)">
  <rect x="52" y="14" width="16" height="10" rx="3" fill="{primary}"/>
  <rect x="54" y="24" width="12" height="56" fill="{accent}"/>
  <rect x="54" y="80" width="12" height="8" fill="{soft}"/>
  <path d="M54 88h12l-6 16z" fill="{ink}"/>
  <path d="M57 96h6l-3 8z" fill="{paper}"/>
</g>`,
  lightbulb: `
<circle cx="60" cy="48" r="26" fill="{accent}"/>
<path d="M50 70h20v12a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="{ink}"/>
<path d="M52 80h16M54 88h12" stroke="{paper}" stroke-width="3" stroke-linecap="round"/>
<path d="M60 14V6M34 26l-6-6M86 26l6-6M26 48h-8M94 48h8" stroke="{primary}" stroke-width="4" stroke-linecap="round"/>`,
  globe: `
<circle cx="60" cy="60" r="36" fill="{soft}" stroke="{primary}" stroke-width="4"/>
<path d="M30 48h60M26 60h68M30 72h60" stroke="{primary}" stroke-width="3"/>
<ellipse cx="60" cy="60" rx="16" ry="36" fill="none" stroke="{primary}" stroke-width="3"/>
<path d="M38 54c8 5 16-3 24 1s14 1 20-3" stroke="{accent}" stroke-width="6" fill="none" stroke-linecap="round"/>
<circle cx="78" cy="40" r="6" fill="{highlight}"/>`,
  microscope: `
<rect x="22" y="94" width="64" height="10" rx="5" fill="{ink}"/>
<rect x="40" y="60" width="34" height="34" rx="4" fill="{primary}"/>
<path d="M52 60c0-14 8-24 22-28" stroke="{primary}" stroke-width="10" fill="none" stroke-linecap="round"/>
<rect x="66" y="18" width="16" height="28" rx="7" transform="rotate(30 74 32)" fill="{accent}" stroke="{ink}" stroke-width="4"/>
<circle cx="46" cy="76" r="9" fill="{paper}" stroke="{accent}" stroke-width="4"/>`,
  flask: `
<path d="M50 20h20v24l20 38a10 10 0 0 1-9 15H39a10 10 0 0 1-9-15l20-38z" fill="{paper}" stroke="{ink}" stroke-width="4"/>
<path d="M42 72h36l12 10a10 10 0 0 1-9 15H39a10 10 0 0 1-9-15z" fill="{primary}"/>
<rect x="48" y="14" width="24" height="8" rx="4" fill="{ink}"/>
<circle cx="52" cy="82" r="4" fill="{accent}"/>
<circle cx="66" cy="76" r="3" fill="{accent}"/>`,
  calculator: `
<rect x="28" y="14" width="64" height="92" rx="10" fill="{ink}"/>
<rect x="36" y="24" width="48" height="20" rx="4" fill="{soft}"/>
<g fill="{accent}">
  <rect x="36" y="54" width="14" height="12" rx="3"/>
  <rect x="53" y="54" width="14" height="12" rx="3"/>
  <rect x="70" y="54" width="14" height="12" rx="3"/>
  <rect x="36" y="72" width="14" height="12" rx="3"/>
  <rect x="53" y="72" width="14" height="12" rx="3"/>
  <rect x="70" y="72" width="14" height="12" rx="3"/>
  <rect x="36" y="90" width="31" height="8" rx="3"/>
</g>
<rect x="70" y="90" width="14" height="8" rx="3" fill="{highlight}"/>`,
  shapes: `
<circle cx="40" cy="38" r="18" fill="{accent}"/>
<rect x="66" y="20" width="32" height="32" rx="7" fill="{primary}"/>
<path d="M34 98l20-34 20 34z" fill="{highlight}"/>
<rect x="76" y="66" width="28" height="28" rx="6" fill="{soft}" stroke="{primary}" stroke-width="3"/>`,
  palette: `
<ellipse cx="58" cy="58" rx="36" ry="30" fill="{soft}" stroke="{ink}" stroke-width="4"/>
<circle cx="82" cy="72" r="8" fill="{paper}" stroke="{ink}" stroke-width="3"/>
<circle cx="44" cy="40" r="6" fill="{primary}"/>
<circle cx="62" cy="36" r="6" fill="{accent}"/>
<circle cx="78" cy="46" r="6" fill="{highlight}"/>
<circle cx="40" cy="60" r="6" fill="{primary}"/>`,
  music: `
<path d="M52 26l34-8M86 18v46M52 26v46" stroke="{ink}" stroke-width="6" fill="none" stroke-linecap="round"/>
<ellipse cx="42" cy="76" rx="12" ry="9" fill="{accent}"/>
<ellipse cx="76" cy="68" rx="12" ry="9" fill="{primary}"/>`,
  laptop: `
<rect x="26" y="24" width="68" height="46" rx="6" fill="{ink}"/>
<rect x="32" y="30" width="56" height="34" rx="3" fill="{soft}"/>
<rect x="16" y="74" width="88" height="10" rx="5" fill="{primary}"/>
<path d="M40 88h40" stroke="{accent}" stroke-width="6" stroke-linecap="round"/>
<path d="M40 46l10 10 18-20" stroke="{primary}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  plant: `
<rect x="40" y="74" width="40" height="26" rx="6" fill="{primary}"/>
<path d="M60 74c0-18-8-30-22-34 0 16 8 28 22 34z" fill="{soft}" stroke="{ink}" stroke-width="3"/>
<path d="M60 74c0-22 8-36 24-40 0 20-8 34-24 40z" fill="{accent}" stroke="{ink}" stroke-width="3"/>
<path d="M60 74V34" stroke="{ink}" stroke-width="4"/>`,
  sun: `
<circle cx="60" cy="60" r="22" fill="{accent}"/>
<g stroke="{primary}" stroke-width="5" stroke-linecap="round">
  <path d="M60 20v-8M60 108v-8M20 60h-8M108 60h-8M32 32l-6-6M94 94l-6-6M88 32l6-6M26 94l6-6"/>
</g>
<circle cx="52" cy="56" r="3" fill="{ink}"/>
<circle cx="68" cy="56" r="3" fill="{ink}"/>
<path d="M52 66c4 4 12 4 16 0" stroke="{ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  star: `
<path d="M60 14l13 27 30 4-22 21 5 30-26-14-26 14 5-30-22-21 30-4z" fill="{accent}" stroke="{ink}" stroke-width="4" stroke-linejoin="round"/>
<circle cx="52" cy="58" r="3" fill="{ink}"/>
<circle cx="68" cy="58" r="3" fill="{ink}"/>
<path d="M53 66c4 3 10 3 14 0" stroke="{ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  flag: `
<path d="M36 14v92" stroke="{ink}" stroke-width="7" stroke-linecap="round"/>
<path d="M40 20h54l-10 18 10 18H40z" fill="{primary}"/>
<circle cx="56" cy="38" r="7" fill="{accent}"/>
<path d="M42 82h44" stroke="{soft}" stroke-width="6" stroke-linecap="round"/>`,
  'paper-plane': `
<path d="M12 58L108 16 76 106 54 74z" fill="{primary}"/>
<path d="M12 58l42 16 54-58" fill="{accent}"/>
<path d="M108 16L54 74l4 28z" fill="{soft}"/>`,
  trophy: `
<path d="M38 20h44v20c0 16-10 26-22 26s-22-10-22-26z" fill="{accent}" stroke="{ink}" stroke-width="4"/>
<path d="M38 26H24c0 14 6 20 16 20M82 26h14c0 14-6 20-16 20" fill="none" stroke="{ink}" stroke-width="4"/>
<rect x="52" y="66" width="16" height="14" fill="{ink}"/>
<rect x="36" y="80" width="48" height="12" rx="4" fill="{primary}"/>
<path d="M60 30l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="{paper}"/>`,
  magnifier: `
<circle cx="52" cy="50" r="26" fill="{soft}" stroke="{ink}" stroke-width="6"/>
<path d="M72 70l24 24" stroke="{ink}" stroke-width="10" stroke-linecap="round"/>
<path d="M40 50a12 12 0 0 1 12-12" stroke="{primary}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  teacher: `
<circle cx="52" cy="30" r="14" fill="{accent}" stroke="{ink}" stroke-width="3"/>
<path d="M32 52h40l8 34H24z" fill="{primary}"/>
<path d="M42 86v20M62 86v20" stroke="{ink}" stroke-width="7" stroke-linecap="round"/>
<path d="M76 62l24-30" stroke="{highlight}" stroke-width="5" stroke-linecap="round"/>`,
  learners: `
<circle cx="42" cy="36" r="12" fill="{accent}" stroke="{ink}" stroke-width="3"/>
<path d="M24 56h36l5 28H19z" fill="{primary}"/>
<circle cx="80" cy="42" r="10" fill="{soft}" stroke="{ink}" stroke-width="3"/>
<path d="M66 60h30l4 24H61z" fill="{highlight}"/>`,
  speech: `
<path d="M30 22h60a16 16 0 0 1 16 16v24a16 16 0 0 1-16 16H58L36 100V78H30a16 16 0 0 1-16-16V38a16 16 0 0 1 16-16z" fill="{soft}" stroke="{ink}" stroke-width="4"/>
<circle cx="42" cy="50" r="5" fill="{primary}"/>
<circle cx="60" cy="50" r="5" fill="{primary}"/>
<circle cx="78" cy="50" r="5" fill="{primary}"/>`,
  heart: `
<path d="M60 102S18 76 18 46a22 22 0 0 1 42-8 22 22 0 0 1 42 8c0 30-42 56-42 56z" fill="{highlight}" stroke="{ink}" stroke-width="4" stroke-linejoin="round"/>
<path d="M30 40a12 12 0 0 1 14-8" stroke="{paper}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  'scene-ap': `
<rect x="8" y="12" width="104" height="78" rx="10" fill="{paper}" stroke="{ink}" stroke-width="3"/>
<path d="M18 30h84M18 48h84M18 66h84M38 18v66M60 18v66M82 18v66" stroke="{soft}" stroke-width="2"/>
<path d="M52 38l10-7 12 9-5 15-15 5-10-10z" fill="{highlight}" stroke="{ink}" stroke-width="3"/>
<circle cx="60" cy="45" r="4" fill="{accent}"/>
<path d="M18 99h84" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>
<circle cx="28" cy="100" r="12" fill="{accent}" stroke="{ink}" stroke-width="3"/><circle cx="92" cy="100" r="12" fill="{accent}" stroke="{ink}" stroke-width="3"/>
<rect x="24" y="88" width="72" height="12" rx="4" fill="{primary}" stroke="{ink}" stroke-width="3"/>
<path d="M32 91h14M74 91h14" stroke="{paper}" stroke-width="3"/>`,
  'scene-science': `
<circle cx="88" cy="24" r="13" fill="{accent}" stroke="{ink}" stroke-width="3"/><circle cx="88" cy="24" r="5" fill="{paper}"/>
<path d="M14 94h92" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>
<rect x="16" y="76" width="40" height="18" rx="4" fill="{primary}" stroke="{ink}" stroke-width="3"/>
<path d="M27 76V55c0-12 8-22 20-25" stroke="{primary}" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M45 30l17-8 9 12-17 8z" fill="{accent}" stroke="{ink}" stroke-width="3"/>
<path d="M70 48h16v16l12 22a8 8 0 0 1-7 8H65a8 8 0 0 1-7-8l12-22z" fill="{paper}" stroke="{ink}" stroke-width="3"/>
<path d="M64 75h28l5 10a8 8 0 0 1-7 8H65a8 8 0 0 1-7-8z" fill="{highlight}"/>`,
  'scene-math': `
<rect x="12" y="14" width="96" height="72" rx="10" fill="{soft}" stroke="{ink}" stroke-width="3"/>
<circle cx="34" cy="35" r="14" fill="{accent}" stroke="{ink}" stroke-width="3"/><path d="M27 35h14M34 28v14" stroke="{ink}" stroke-width="3"/>
<rect x="55" y="21" width="30" height="28" rx="5" fill="{primary}"/><path d="M62 35h16M70 27v16" stroke="{paper}" stroke-width="3"/>
<path d="M25 68h18l-9-16z" fill="{highlight}" stroke="{ink}" stroke-width="3"/><rect x="57" y="58" width="28" height="22" rx="4" fill="{paper}" stroke="{primary}" stroke-width="3"/>
<path d="M64 69h14M71 62v14" stroke="{primary}" stroke-width="3"/>`,
  'scene-reading': `
<path d="M12 28c18-8 32-4 48 6v62c-16-10-30-14-48-6z" fill="{paper}" stroke="{ink}" stroke-width="3"/>
<path d="M108 28c-18-8-32-4-48 6v62c16-10 30-14 48-6z" fill="{soft}" stroke="{ink}" stroke-width="3"/>
<path d="M60 34v62" stroke="{ink}" stroke-width="3"/><path d="M23 43h25M23 53h25M23 63h20M72 43h25M72 53h25M72 63h20" stroke="{primary}" stroke-width="3" stroke-linecap="round"/>
<path d="M18 22c8-9 18-10 26-2M94 20c8-8 16-7 22 1" stroke="{accent}" stroke-width="5" fill="none" stroke-linecap="round"/>
<circle cx="60" cy="18" r="7" fill="{highlight}"/>`,
  'scene-kinder': `
<circle cx="60" cy="52" r="28" fill="{accent}" stroke="{ink}" stroke-width="3"/><circle cx="50" cy="48" r="3" fill="{ink}"/><circle cx="70" cy="48" r="3" fill="{ink}"/>
<path d="M50 61c6 7 14 7 20 0" stroke="{ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M18 24l8-12 8 12M86 24l8-12 8 12" fill="{highlight}" stroke="{ink}" stroke-width="3"/>
<circle cx="24" cy="88" r="12" fill="{primary}"/><circle cx="60" cy="96" r="12" fill="{highlight}"/><circle cx="96" cy="88" r="12" fill="{primary}"/>
<path d="M24 88l36 8 36-8" stroke="{ink}" stroke-width="3" fill="none" stroke-dasharray="4 4"/>`,
};

export const ILLUSTRATION_LABELS = {
  book: 'Book',
  pencil: 'Pencil',
  lightbulb: 'Idea',
  globe: 'Globe',
  microscope: 'Microscope',
  flask: 'Science flask',
  calculator: 'Calculator',
  shapes: 'Shapes',
  palette: 'Art palette',
  music: 'Music note',
  laptop: 'Computer',
  plant: 'Plant',
  sun: 'Sunshine',
  star: 'Star',
  flag: 'Flag',
  'paper-plane': 'Paper plane',
  trophy: 'Trophy',
  magnifier: 'Magnifier',
  teacher: 'Teacher',
  learners: 'Learners',
  speech: 'Speech bubble',
  heart: 'Heart',
  'scene-ap': 'Philippine map journey',
  'scene-science': 'Science discovery scene',
  'scene-math': 'Math workshop scene',
  'scene-reading': 'Reading story scene',
  'scene-kinder': 'Kindergarten play scene',
};

export const DEFAULT_ILLUSTRATION = 'lightbulb';

const SUBJECT_MATCHES = [
  { pattern: /math|matemat|arithmetic|geometry|algebra|statistics/i, ids: ['calculator', 'shapes'] },
  { pattern: /science|siyens|physics|chemistry|biology|earth/i, ids: ['microscope', 'flask'] },
  { pattern: /araling|social studies|\bap\b|history|geography|kasaysayan/i, ids: ['globe', 'flag'] },
  { pattern: /english|language|reading|literacy|komunikasyon|communication/i, ids: ['book', 'speech'] },
  { pattern: /filipino|mother tongue|panitikan/i, ids: ['book', 'flag'] },
  { pattern: /mapeh|music|arts|\bpe\b|health|musika|sining/i, ids: ['palette', 'music'] },
  { pattern: /tle|epp|ict|computer|technology|entrepreneur/i, ids: ['laptop', 'pencil'] },
  { pattern: /esp|values|edukasyon sa pagpapakatao|gmrc|character|life and career/i, ids: ['heart', 'learners'] },
  { pattern: /kindergarten|kinder/i, ids: ['sun', 'plant'] },
];

const SUBJECT_SCENES = [
  { pattern: /math|matemat|arithmetic|geometry|algebra|statistics/i, id: 'scene-math' },
  { pattern: /science|siyens|physics|chemistry|biology|earth/i, id: 'scene-science' },
  { pattern: /araling|social studies|\bap\b|history|geography|kasaysayan/i, id: 'scene-ap' },
  { pattern: /english|language|reading|literacy|komunikasyon|communication|filipino|mother tongue|panitikan/i, id: 'scene-reading' },
  { pattern: /kindergarten|kinder/i, id: 'scene-kinder' },
];

/** Best-guess illustration for a subject, with a grade-level fallback. */
export function illustrationForSubject(subject, gradeLevel) {
  const text = String(subject || '');
  for (const entry of SUBJECT_MATCHES) {
    if (entry.pattern.test(text)) return entry.ids[0];
  }
  if (String(gradeLevel) === 'K') return 'sun';
  return DEFAULT_ILLUSTRATION;
}

/** Richer fallback scenes for exported slides; the compact icons remain useful in the editor. */
export function illustrationSceneForSubject(subject, gradeLevel) {
  const text = String(subject || '');
  for (const entry of SUBJECT_SCENES) {
    if (entry.pattern.test(text)) return entry.id;
  }
  if (String(gradeLevel) === 'K') return 'scene-kinder';
  return illustrationForSubject(subject, gradeLevel);
}

/** Choose a fallback scene from the actual slide context, not only its subject. */
export function illustrationForSlide({ subject, gradeLevel, topic, title, bullets } = {}) {
  const text = [subject, topic, title, ...(Array.isArray(bullets) ? bullets : [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/digestive|cell|protein|ecosystem|matter|energy|force|experiment|laboratory|microscope|plant cell|animal cell/.test(text)) {
    return 'scene-science';
  }
  if (/equation|fraction|geometry|triangle|angle|multiply|divide|addition|subtraction|graph|number|pattern|measurement/.test(text)) {
    return 'scene-math';
  }
  if (/read|story|poem|grammar|sentence|vocabulary|panitikan|talasalitaan|alamat|epiko|dialogue|communicat|komunikasyon/.test(text)) {
    return 'scene-reading';
  }
  if (/map|location|neighbor|country|sea|water|island|climate|livelihood|barangay|government|democracy|history|culture|kalayaan|bansa|lokasyon|kabuhayan/.test(text)) {
    return 'scene-ap';
  }
  return illustrationSceneForSubject(subject, gradeLevel);
}

export function illustrationIds() {
  return Object.keys(ILLUSTRATIONS);
}

export function illustrationOptions() {
  return illustrationIds().map((id) => [id, ILLUSTRATION_LABELS[id] || id]);
}

function paint(svg, colors) {
  const palette = { ...FALLBACK_COLORS, ...(colors || {}) };
  return svg.replace(/\{(primary|accent|highlight|ink|paper|muted|soft)\}/g, (_, key) => palette[key]);
}

export function illustrationSvg(id, colors) {
  const source = ILLUSTRATIONS[id] || ILLUSTRATIONS[DEFAULT_ILLUSTRATION];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">${paint(
    source,
    colors
  )}</svg>`;
}

export function svgDataUri(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** SVG data URI for on-screen previews (no canvas needed). */
export function illustrationPreviewUri(id, colors) {
  return svgDataUri(illustrationSvg(id, colors));
}

const rasterCache = new Map();

/**
 * Rasterizes one illustration to a PNG data URI. Cached per id + palette + size
 * so a 15-slide deck only draws each distinct image once.
 */
export async function illustrationDataUri(id, colors, { size = 512 } = {}) {
  const key = `${id}|${size}|${JSON.stringify(colors || {})}`;
  if (rasterCache.has(key)) return rasterCache.get(key);
  const uri = await rasterizeSvg(illustrationSvg(id, colors), size);
  rasterCache.set(key, uri);
  return uri;
}

export function rasterizeSvg(svg, size = 512) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Illustration rendering needs a browser canvas.'));
      return;
    }
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error('Could not render the illustration.'));
    image.src = svgDataUri(svg);
  });
}

/** 'data:image/png;base64,...' -> Uint8Array (for docx ImageRun). */
export function dataUriToBytes(dataUri) {
  const match = /^data:([^;]+);base64,(.*)$/i.exec(String(dataUri || ''));
  if (!match) throw new Error('Not a base64 data URI.');
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
