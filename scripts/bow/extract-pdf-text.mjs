#!/usr/bin/env node
/**
 * First-pass text extraction from a DepEd BOW PDF.
 *
 * Usage: node scripts/bow/extract-pdf-text.mjs <file.pdf>
 *
 * Prints the text runs found in FlateDecode content streams. It is deliberately
 * dependency-free and heuristic: always review the output against the original
 * document before adding entries to js/bow-data.js.
 */
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/bow/extract-pdf-text.mjs <file.pdf>');
  process.exit(1);
}

const buffer = readFileSync(file);
const raw = buffer.toString('latin1');
const streams = [];
const streamRe = /stream\r?\n/g;
// Image and font streams can inflate to hundreds of megabytes; cap the output
// so one oversized stream cannot stall extraction of the whole document.
const MAX_STREAM_BYTES = 32 * 1024 * 1024;
let match;
while ((match = streamRe.exec(raw))) {
  const start = match.index + match[0].length;
  const end = raw.indexOf('endstream', start);
  if (end < 0) continue;
  try {
    const text = inflateSync(buffer.subarray(start, end), {
      maxOutputLength: MAX_STREAM_BYTES,
    }).toString('latin1');
    if (/BT|Tj|TJ/.test(text)) streams.push(text);
  } catch {
    // Not a FlateDecode content stream (fonts, images), or larger than the
    // cap; skip it.
  }
}

function unescapePdf(value) {
  return value.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, escape) => {
    if (/^[0-7]+$/.test(escape)) return String.fromCharCode(parseInt(escape, 8));
    return { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[escape] || escape;
  });
}

const lines = [];

/**
 * Reads a PDF literal string starting at `start` (the "(" character).
 * Returns the raw string body and the index just past its closing ")".
 */
function readLiteralString(content, start) {
  let i = start + 1;
  let depth = 1;
  let value = '';
  while (i < content.length && depth > 0) {
    const ch = content[i];
    if (ch === '\\') {
      value += ch + (content[i + 1] || '');
      i += 2;
      continue;
    }
    if (ch === '(') depth += 1;
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        i += 1;
        break;
      }
    }
    value += ch;
    i += 1;
  }
  return { value, end: i };
}

/** If the next operator after `i` is `name`, returns the index past it. */
function skipOperator(content, i, name) {
  const match = /^\s*([A-Za-z*]+)/.exec(content.slice(i, i + 8));
  return match && match[1] === name ? i + match[0].length : i;
}

// Linear scan over the content stream. A regex-based tokenizer can backtrack
// catastrophically on malformed or unusual PDF operators, so walk the stream
// once instead: strings and arrays are consumed wholesale, operators advance
// the cursor.
for (const content of streams) {
  let line = '';
  const flush = () => {
    if (line.trim()) lines.push(line);
    line = '';
  };
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '(') {
      const { value, end } = readLiteralString(content, i);
      const next = skipOperator(content, end, 'Tj');
      if (next !== end) {
        line += unescapePdf(value);
        i = next;
      } else {
        i = end;
      }
      continue;
    }
    if (ch === '[') {
      let j = i + 1;
      const parts = [];
      while (j < content.length && content[j] !== ']') {
        if (content[j] === '(') {
          const { value, end } = readLiteralString(content, j);
          parts.push(value);
          j = end;
        } else {
          j += 1;
        }
      }
      const next = skipOperator(content, j + 1, 'TJ');
      if (next !== j + 1) {
        line += parts.map((part) => unescapePdf(part)).join('');
        i = next;
      } else {
        i = j + 1;
      }
      continue;
    }
    if (ch === 'T' && (content[i + 1] === '*' || content[i + 1] === 'd' || content[i + 1] === 'D')) {
      flush();
      i += 2;
      continue;
    }
    i += 1;
  }
  flush();
}

console.log(lines.join('\n'));
