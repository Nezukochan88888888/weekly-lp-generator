/**
 * One AI illustration per slide, generated with an image-capable Gemini model.
 *
 * Prompts are fully grounded in the lesson plan: the slide's own day, title,
 * bullets and worksheet code are what the picture must teach. The caller keeps
 * the built-in SVG illustration whenever generation fails, so a deck always
 * exports.
 */
import { gradeBand } from './prompt.js';

const STYLE = [
  "Flat vector children's book illustration for a Philippine classroom slide.",
  'Soft rounded shapes, warm friendly palette with DepEd blue, gold and red accents, clean composition with generous negative space, subtle paper texture.',
  'When people appear, draw Filipino children and teachers as simple friendly cartoon figures - never photorealistic faces.',
  'Absolutely no text, letters, numbers, signage or logos anywhere in the image.',
  '16:9 landscape with safe margins, so nothing important is cropped.',
  'The illustration must be semantically specific to this slide: show 2-4 concrete objects, actions or places named or clearly implied by the slide content.',
  'Do not use a generic globe, book, classroom, microscope or smiling children unless that object is directly relevant to the slide.',
  'Do not add unrelated decorative subjects that could make the lesson meaning ambiguous.',
].join(' ');

const LAYOUT_DIRECTIONS = {
  divider:
    'A full-slide scene that sets up the day: the topic in action, with the key objects a child would recognize.',
  activity:
    'Children seated or grouped, eagerly working on the worksheet activity, with the worksheet objects clearly visible.',
  recap:
    'A cheerful summary montage: the main symbols of the week arranged around a happy class.',
  'big-idea':
    'One symbolic hero object or moment that captures the big idea, large and centered.',
  vocabulary:
    'A few clear objects that represent the terms, arranged like flashcards on a table.',
  comparison:
    'A split composition contrasting the two sides of the comparison with simple icons and scenes.',
  quote:
    'A quiet, reflective scene that matches the quote, leaving room for words elsewhere on the slide.',
  'bullets-image':
    'One clear scene that captures the main idea, with room for bullet text on the other side.',
  bullets: 'One clear scene that captures the main idea.',
};

/** The image prompt for one slide, grounded in the plan and the slide text. */
export function slideIllustrationPrompt({ plan, slide } = {}) {
  const meta = plan?.meta || {};
  const band = gradeBand(meta.gradeLevel);
  const direction =
    LAYOUT_DIRECTIONS[slide?.layout] ||
    (slide?.type === 'divider' ? LAYOUT_DIRECTIONS.divider : LAYOUT_DIRECTIONS.bullets);
  const bullets = (Array.isArray(slide?.bullets) ? slide.bullets : []).slice(0, 5).join('; ');
  return [
    'Illustration for one slide of a DepEd Philippines lesson deck.',
    `Subject: ${meta.subject || 'class'}. Grade level: ${meta.gradeLabel || ''} (age band ${band}).`,
    meta.trackStrand ? `Track/strand: ${meta.trackStrand}.` : '',
    meta.topic ? `Lesson topic: ${meta.topic}.` : '',
    meta.quarter ? `Term/quarter: ${meta.quarter}.` : '',
    slide?.day ? `Day: ${slide.day}.` : '',
    slide?.title ? `Slide title: ${slide.title}.` : '',
    bullets ? `Slide content: ${bullets}.` : '',
    'Relevance check: prioritize the slide title and content over the broad subject label; the image should help a learner recall the exact concept shown on this slide.',
    slide?.worksheetCode ? `Worksheet shown on this slide: ${slide.worksheetCode}.` : '',
    `Scene: ${slide?.worksheetCode ? LAYOUT_DIRECTIONS.activity : direction}`,
    STYLE,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Stable cache key so re-exporting a deck never pays for the same image twice. */
export function hashPrompt(prompt) {
  const text = String(prompt || '');
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return `${hash.toString(36)}-${text.length}`;
}

const cache = new Map();

export function clearIllustrationCache() {
  cache.clear();
}

const DEFAULT_SPACE = 'black-forest-labs/FLUX.1-schnell';

function bytesToBase64(bytes) {
  if (typeof btoa === 'function') {
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

/** A Blob (image response) as a data URI. */
export async function blobToDataUri(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return `data:${blob.type || 'image/png'};base64,${bytesToBase64(bytes)}`;
}

/** PowerPoint embeds PNG most reliably; re-encode when a canvas exists. */
async function toPngDataUri(blob) {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return '';
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

/** The configured Gemini client as an image provider (needs image quota). */
export function geminiImageProvider(client) {
  return {
    id: 'gemini',
    available: async () => Boolean(client.resolveImageModel && (await client.resolveImageModel())),
    generate: (prompt) => client.generateImage({ prompt }),
  };
}

/**
 * A free, key-less image provider: a public Hugging Face Space running FLUX.
 * Spaces send CORS headers, so a static page can call their Gradio API.
 * It is shared community compute, so it is slow and may queue or sleep.
 */
export function hfSpaceImageProvider({
  spaceId = DEFAULT_SPACE,
  width = 1024,
  height = 576,
  steps = 4,
  seed = 0,
  fetchImpl,
} = {}) {
  const doFetch = fetchImpl || ((...args) => fetch(...args));
  const base = `https://${String(spaceId).replace(/[/.]/g, '-').toLowerCase()}.hf.space`;
  return {
    id: 'hf-space',
    available: async () => true,
    async generate(prompt) {
      const call = await doFetch(`${base}/gradio_api/call/infer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [prompt, seed, false, width, height, steps] }),
      });
      if (!call.ok) throw new Error(`The free image space is unavailable (${call.status}).`);
      const callJson = await call.json();
      if (!callJson?.event_id) throw new Error('The free image space did not start a job.');

      const stream = await doFetch(`${base}/gradio_api/call/infer/${callJson.event_id}`);
      const text = await stream.text();
      const last = text
        .split('\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => {
          try {
            return JSON.parse(line.slice(6));
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .pop();
      const file = Array.isArray(last)
        ? last.find((value) => value && typeof value === 'object' && typeof value.url === 'string')
        : null;
      if (!file) throw new Error('The free image space returned no image.');

      const imageRes = await doFetch(file.url);
      if (!imageRes.ok) throw new Error(`Could not download the generated image (${imageRes.status}).`);
      const blob = await imageRes.blob();
      return (await toPngDataUri(blob)) || (await blobToDataUri(blob));
    },
  };
}

/**
 * Fills slide.image with a generated illustration.
 *
 * Providers are tried in order per slide (Gemini first, then the free space,
 * by default). Slides that already carry a data URI are kept, a prompt that was
 * generated before is served from the cache, and one failed slide keeps its
 * built-in illustration. A provider that reports quota/auth failure is dropped
 * for the rest of the run, and the run stops once none is left.
 */
export async function generateSlideImages({ providers, client, plan, slides, onProgress = () => {} } = {}) {
  const list = Array.isArray(slides) ? slides : [];
  if (!list.length) return list;
  const requested =
    Array.isArray(providers) && providers.length
      ? providers
      : client
        ? [geminiImageProvider(client)]
        : [];
  const active = [];
  for (const provider of requested) {
    try {
      if (await provider.available()) active.push(provider);
    } catch {
      /* unavailable */
    }
  }
  if (!active.length) return list;

  const total = list.length;
  const out = [];
  const dead = new Set();
  for (let index = 0; index < total; index += 1) {
    const slide = list[index];
    if (String(slide?.image || '').startsWith('data:')) {
      out.push(slide);
      continue;
    }
    onProgress({ done: index + 1, total, slide });
    const prompt = slideIllustrationPrompt({ plan, slide });
    const key = hashPrompt(prompt);
    if (cache.has(key)) {
      out.push({ ...slide, image: cache.get(key) });
      continue;
    }
    let image = '';
    for (const provider of active) {
      if (dead.has(provider.id)) continue;
      try {
        image = await provider.generate(prompt);
        break;
      } catch (error) {
        if (error?.code === 'cancelled') throw error;
        console.warn(`Illustration via ${provider.id} skipped:`, error);
        if (
          ['quota', 'invalid-key', 'forbidden', 'missing-key', 'no-image-model'].includes(error?.code) ||
          error?.status === 429
        ) {
          dead.add(provider.id);
        }
      }
    }
    if (image) {
      cache.set(key, image);
      // Illustrations are large data URIs: keep only the most recent ones.
      while (cache.size > 40) cache.delete(cache.keys().next().value);
      out.push({ ...slide, image });
    } else {
      out.push(slide);
    }
    if (active.every((provider) => dead.has(provider.id))) {
      out.push(...list.slice(index + 1));
      break;
    }
  }
  return out;
}
