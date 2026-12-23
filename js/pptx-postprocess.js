/**
 * Adds a Fade slide transition to a PptxGenJS deck.
 *
 * PptxGenJS has no transition/animation API, so the generated package is
 * edited directly: every ppt/slides/slideN.xml gets
 *   <p:transition spd="med"><p:fade/></p:transition>
 * right after <p:clrMapOvr>...</p:clrMapOvr> (a valid CT_Slide order).
 *
 * The ZIP is read and rebuilt with the native CompressionStream API, so this
 * adds no dependency and works in the browser and in Node.
 */

const SLIDE_ENTRY = /^ppt\/slides\/slide\d+\.xml$/;
const TRANSITION_XML = '<p:transition spd="med"><p:fade/></p:transition>';
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function findEndOfCentralDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const stop = Math.max(0, bytes.length - 65557);
  for (let offset = bytes.length - 22; offset >= stop; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) return offset;
  }
  throw new Error('Not a ZIP package: end of central directory not found.');
}

/** Reads a ZIP package into [{ name, data }] (data decompressed). */
export async function unzip(bytes) {
  const source = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
  const eocd = findEndOfCentralDirectory(source);
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw new Error('Damaged ZIP package: bad central directory entry.');
    }
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = textDecoder.decode(source.subarray(offset + 46, offset + 46 + nameLength));
    if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE) {
      throw new Error(`Damaged ZIP package: bad local header for ${name}.`);
    }
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = source.subarray(dataStart, dataStart + compressedSize);
    entries.push({ name, data: method === 0 ? raw.slice() : await inflateRaw(raw) });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Writes [{ name, data }] into a fresh ZIP package. */
export async function zip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const name = textEncoder.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const deflated = await deflateRaw(data);
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, LOCAL_SIGNATURE, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true); // UTF-8 names
    localView.setUint16(8, method, true);
    localView.setUint16(10, 0, true); // time
    localView.setUint16(12, 0x21, true); // date: 1980-01-01
    localView.setUint32(14, crc, true);
    localView.setUint32(18, payload.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, name.length, true);
    local.set(name, 30);
    localParts.push(local, payload);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, CENTRAL_SIGNATURE, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, method, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x21, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, payload.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);
    centralParts.push(central);

    offset += local.length + payload.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, EOCD_SIGNATURE, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return concat([...localParts, ...centralParts, end]);
}

/** Idempotently adds the Fade transition to one slide's XML. */
export function injectFadeTransition(xml) {
  if (xml.includes('<p:transition')) return xml;
  const close = '</p:clrMapOvr>';
  if (xml.includes(close)) return xml.replace(close, `${close}${TRANSITION_XML}`);
  return xml.replace('</p:sld>', `${TRANSITION_XML}</p:sld>`);
}

/**
 * Returns a new PPTX blob with the Fade transition on every slide.
 * Throws when no slide XML was found, so the caller can export without it.
 */
export async function addFadeTransitions(pptxBlob) {
  const bytes = new Uint8Array(await pptxBlob.arrayBuffer());
  const entries = await unzip(bytes);
  let touched = 0;
  const updated = [];
  for (const entry of entries) {
    if (SLIDE_ENTRY.test(entry.name)) {
      const xml = textDecoder.decode(entry.data);
      const next = injectFadeTransition(xml);
      if (next !== xml) {
        touched += 1;
        updated.push({ name: entry.name, data: textEncoder.encode(next) });
        continue;
      }
    }
    updated.push(entry);
  }
  if (!touched) throw new Error('No slide XML found to add the Fade transition.');
  const zipped = await zip(updated);
  return new Blob([zipped], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}
