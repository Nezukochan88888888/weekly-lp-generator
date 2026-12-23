/** Inlines CSS, JS modules and the docx UMD into one standalone HTML file. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = (path) => readFile(join(root, path), 'utf8');

const ENTRY = 'app.js';

function scriptTag(code) {
  // Raw JS inlined into HTML can be terminated early by sequences like
  // "</script>", "<!--" or "<script". Encode as base64 and evaluate the
  // decoded text instead: no byte sequence can break the HTML parser.
  const b64 = Buffer.from(code, 'utf8').toString('base64');
  return `<script>
(function () {
  var root = document.documentElement;
  root.setAttribute('data-inline-run', String((Number(root.getAttribute('data-inline-run')) || 0) + 1));
  try {
    var bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), function (c) { return c.charCodeAt(0); });
    (0, eval)(new TextDecoder().decode(bytes));
  } catch (error) {
    root.setAttribute('data-inline-error', String((error && error.stack) || error));
  }
})();
</script>`;
}

function transformModule(source, id) {
  const exported = [];
  let body = source;

  body = body.replace(
    /^import\s+\{([^}]+)\}\s+from\s+['"]\.\/([^'"]+)['"];?\s*$/gm,
    (_, names, specifier) => {
      const binding = names
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => {
          const [original, alias] = name.split(/\s+as\s+/);
          return alias ? `${original}: ${alias}` : original;
        })
        .join(', ');
      return `const { ${binding} } = __require(${JSON.stringify(specifier)});`;
    }
  );

  body = body.replace(
    /^export\s+(const|let|var|function|class|async\s+function)\s+([A-Za-z_$][\w$]*)/gm,
    (_, kind, name) => {
      exported.push(name);
      return `${kind} ${name}`;
    }
  );

  body = body.replace(/^export\s+\{([^}]+)\};?\s*$/gm, (_, names) => {
    names
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .forEach((name) => {
        const [original, alias] = name.split(/\s+as\s+/);
        exported.push(alias ? `${alias}:${original}` : original);
      });
    return '';
  });

  if (/^\s*(import\s|export\s)/m.test(body)) {
    throw new Error(`Unsupported import/export syntax left in ${id}`);
  }

  const assignments = exported
    .map((name) => {
      const [publicName, localName] = name.includes(':') ? name.split(':') : [name, name];
      return `__exports.${publicName.trim()} = ${localName.trim()};`;
    })
    .join('\n');

  return `__modules[${JSON.stringify(id)}] = function (__exports, __require) {\n${body}\n${assignments}\n};`;
}

async function collectModules(id, seen, order) {
  if (seen.has(id)) return;
  seen.add(id);
  const source = await readFile(join(root, 'js', id), 'utf8');
  const deps = [
    ...source.matchAll(/^import\s+\{[^}]+\}\s+from\s+['"]\.\/([^'"]+)['"];?\s*$/gm),
  ].map((match) => match[1]);
  for (const dep of deps) await collectModules(dep, seen, order);
  order.push({ id, source });
}

const seen = new Set();
const order = [];
await collectModules(ENTRY, seen, order);

const runtime = `const __modules = {};
const __cache = {};
function __require(id) {
  if (__cache[id]) return __cache[id].exports;
  const module = { exports: {} };
  __cache[id] = module;
  __modules[id](module.exports, __require);
  return module.exports;
}`;

const moduleCode = [
  runtime,
  ...order.map(({ id, source }) => transformModule(source, id)),
  `__require(${JSON.stringify(ENTRY)});`,
].join('\n\n');

const css = await read('css/styles.css');
const docxUmd = await read('vendor/docx.umd.js');
const pptxBundle = await read('vendor/pptxgen.bundle.js');

let html = await read('index.html');
const replacements = [
  ['<link rel="stylesheet" href="css/styles.css" />', `<style>\n${css}\n</style>`],
  ['<script src="vendor/docx.umd.js"></script>', scriptTag(docxUmd)],
  ['<script src="vendor/pptxgen.bundle.js"></script>', scriptTag(pptxBundle)],
  ['<script type="module" src="js/app.js"></script>', scriptTag(moduleCode)],
];

for (const [needle, replacement] of replacements) {
  if (!html.includes(needle)) throw new Error(`Expected marker not found in index.html: ${needle}`);
  html = html.replace(needle, replacement);
}

await mkdir(join(root, 'dist'), { recursive: true });
const outFile = join(root, 'dist', 'deped-lesson-plan.html');
await writeFile(outFile, html);
console.log(`Wrote ${outFile} (${(html.length / 1024).toFixed(1)} KB)`);
