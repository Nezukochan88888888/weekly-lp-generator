/**
 * Converts the Gemini responseSchema built in js/schema.js into the strict
 * JSON Schema dialect required by OpenAI-compatible structured outputs.
 *
 * Differences handled here:
 * - Strict mode requires `additionalProperties: false` and every property
 *   listed in `required` for every object (Gemini allows partial objects).
 * - Only a safe subset of constraints is kept: type, description, enum,
 *   items, properties, required. Gemini-only/unsupported keywords such as
 *   minItems, maxItems and propertyOrdering are dropped; js/ir.js still
 *   normalizes counts and shapes after parsing.
 */

const TYPE_MAP = {
  ARRAY: 'array',
  OBJECT: 'object',
  STRING: 'string',
  NUMBER: 'number',
  INTEGER: 'integer',
  BOOLEAN: 'boolean',
  NULL: 'null',
};

function normalizeType(type) {
  if (type == null) return '';
  const raw = String(type).toLowerCase();
  return TYPE_MAP[raw.toUpperCase()] || raw;
}

function convert(node) {
  if (!node || typeof node !== 'object') return {};
  const type = normalizeType(node.type);
  const out = {};
  if (type) out.type = type;
  if (node.description) out.description = String(node.description);
  if (Array.isArray(node.enum)) out.enum = node.enum.slice();

  if (type === 'array') {
    out.items = convert(node.items || { type: 'string' });
    return out;
  }

  if (type === 'object') {
    const properties = {};
    const source = node.properties && typeof node.properties === 'object' ? node.properties : {};
    for (const [key, value] of Object.entries(source)) properties[key] = convert(value);
    out.properties = properties;
    // Strict structured outputs require every declared property to be required.
    // Empty-object schemas are rejected by some providers, so allow extras only then.
    const keys = Object.keys(properties);
    if (keys.length) {
      out.required = keys;
      out.additionalProperties = false;
    }
    return out;
  }

  return out;
}

/** Returns a new strict-schema object; the input schema is not mutated. */
export function toStrictJsonSchema(schema) {
  return convert(schema || { type: 'object', properties: {} });
}
