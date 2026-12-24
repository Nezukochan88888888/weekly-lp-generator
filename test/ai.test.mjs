import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, DEFAULT_PROVIDER, PROVIDERS } from '../js/config.js';
import { createAIProvider, providerIds, providerPreset } from '../js/ai.js';
import { GeminiClient } from '../js/gemini.js';
import { OpenAIClient } from '../js/openai.js';

test('every provider preset is complete and Gemini is the default', () => {
  assert.equal(DEFAULT_PROVIDER, 'gemini');
  assert.ok(PROVIDERS.gemini);
  assert.deepEqual(providerIds(), Object.keys(PROVIDERS));
  for (const [id, preset] of Object.entries(PROVIDERS)) {
    assert.equal(preset.id, id);
    assert.ok(['gemini', 'openai'].includes(preset.kind), `${id} kind`);
    assert.ok(preset.label && preset.badge !== undefined, `${id} label/badge`);
    assert.match(preset.apiBase, /^https:\/\//, `${id} apiBase`);
    assert.ok(preset.keyLabel && preset.keyPlaceholder && preset.keyUrl, `${id} key metadata`);
    assert.ok(preset.keyLinkLabel && preset.keyNote, `${id} key copy`);
    assert.ok(preset.modelPlaceholder && preset.modelNote, `${id} model copy`);
    assert.ok(Number.isFinite(preset.temperature), `${id} temperature`);
    assert.ok(Number.isFinite(preset.maxOutputTokens), `${id} maxOutputTokens`);
  }
  assert.equal(PROVIDERS.xai.paid, true);
  assert.match(PROVIDERS.openrouter.keyNote, /:free/);
  assert.equal(providerPreset('unknown'), PROVIDERS.gemini);
  assert.equal(providerPreset('groq'), PROVIDERS.groq);
});

test('createAIProvider returns the right client per provider', () => {
  const gemini = createAIProvider({ config: CONFIG, apiKey: 'k' });
  assert.ok(gemini instanceof GeminiClient);
  assert.equal(gemini.kind, 'gemini');
  assert.equal(gemini.apiBase, CONFIG.ai.apiBase);

  const unknown = createAIProvider({ config: CONFIG, providerId: 'nope', apiKey: 'k' });
  assert.ok(unknown instanceof GeminiClient);

  for (const id of ['openrouter', 'groq', 'xai']) {
    const client = createAIProvider({ config: CONFIG, providerId: id, apiKey: 'k', model: 'm-1' });
    assert.ok(client instanceof OpenAIClient, `${id} client`);
    assert.equal(client.kind, 'openai');
    assert.equal(client.apiBase, PROVIDERS[id].apiBase);
    assert.equal(client.model, 'm-1');
    assert.equal(client.label, PROVIDERS[id].label);
  }
});

test('powered mode seam still throws until implemented', () => {
  const config = { ...CONFIG, features: { ...CONFIG.features, poweredMode: true } };
  assert.throws(() => createAIProvider({ config, providerId: 'gemini', apiKey: 'k' }), /powered mode/i);
});
