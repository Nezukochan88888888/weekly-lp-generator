import test from 'node:test';
import assert from 'node:assert/strict';

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    _map: map,
  };
}

globalThis.sessionStorage = makeStorage();
globalThis.localStorage = makeStorage();

const {
  normalizeSettings,
  state,
  persist,
  switchProvider,
  currentModel,
  setModelForCurrent,
  importAllData,
  saveKitDraft,
  loadDraft,
  kitDraftPayload,
} = await import('../js/state.js');

test('normalizeSettings migrates the legacy single model into models.gemini', () => {
  const settings = normalizeSettings({
    model: 'gemini-2.5-flash',
    provider: 'gemini',
    paper: 'Letter',
    rememberKey: true,
  });
  assert.deepEqual(settings, {
    provider: 'gemini',
    models: { gemini: 'gemini-2.5-flash' },
    paper: 'Letter',
    rememberKey: true,
  });
  assert.ok(!('model' in settings));

  const native = normalizeSettings({
    provider: 'openrouter',
    models: { openrouter: 'deepseek/deepseek-chat:free', gemini: ' gemini-x ', nope: 'x' },
    rememberKey: false,
  });
  assert.equal(native.provider, 'openrouter');
  assert.deepEqual(native.models, { openrouter: 'deepseek/deepseek-chat:free', gemini: 'gemini-x' });

  assert.equal(normalizeSettings({ provider: 'unknown' }).provider, 'gemini');
  assert.equal(normalizeSettings(null).paper, 'A4');
});

test('switching providers keeps a separate key and model per provider', () => {
  state.settings.provider = 'gemini';
  state.settings.models = {};
  state.settings.rememberKey = false;
  state.settings.paper = 'A4';
  state.apiKey = 'gemini-key';
  persist.key();
  setModelForCurrent('gemini-2.5-flash');

  assert.equal(switchProvider('nope'), false);
  assert.equal(switchProvider('groq'), true);
  assert.equal(state.settings.provider, 'groq');
  assert.equal(state.apiKey, '');
  assert.equal(currentModel(), '');

  state.apiKey = 'groq-key';
  persist.key();
  setModelForCurrent('openai/gpt-oss-120b');

  assert.equal(switchProvider('gemini'), true);
  assert.equal(state.apiKey, 'gemini-key');
  assert.equal(currentModel(), 'gemini-2.5-flash');

  assert.equal(switchProvider('groq'), true);
  assert.equal(state.apiKey, 'groq-key');
  assert.equal(currentModel(), 'openai/gpt-oss-120b');

  const sessionKeys = [...globalThis.sessionStorage._map.keys()];
  assert.ok(sessionKeys.includes('lpttx.apiKey.session'));
  assert.ok(sessionKeys.includes('lpttx.apiKey.groq.session'));

  persist.clearKey();
  assert.equal(state.apiKey, '');
  assert.equal(globalThis.sessionStorage.getItem('lpttx.apiKey.groq.session'), null);
  assert.equal(globalThis.sessionStorage.getItem('lpttx.apiKey.session'), 'gemini-key');
});

test('restoring an old backup keeps the legacy model on Gemini', () => {
  state.settings = normalizeSettings({ provider: 'gemini', models: {}, paper: 'A4', rememberKey: false });
  importAllData({ settings: { model: 'gemini-old', paper: 'Legal' } });
  assert.equal(state.settings.provider, 'gemini');
  assert.equal(state.settings.models.gemini, 'gemini-old');
  assert.equal(state.settings.paper, 'Legal');
});

test('saveKitDraft persists the kit and strips session-only slide images', () => {
  state.ir = { sections: [{ id: 'objectives', values: ['Learn'] }], meta: { topic: 'Maps' } };
  state.slides = [
    { title: 'Keep art', image: 'map' },
    { title: 'AI art', image: 'data:image/png;base64,abc' },
  ];
  state.worksheets = [{ code: 'WS-1', title: 'Practice' }];
  saveKitDraft();

  const payload = kitDraftPayload();
  assert.equal(payload.slides[0].image, 'map');
  assert.equal(payload.slides[1].image, '');
  const stored = loadDraft();
  assert.equal(stored.plan.meta.topic, 'Maps');
  assert.equal(stored.slides.length, 2);
  assert.equal(stored.slides[1].image, '');
  assert.equal(stored.worksheets[0].code, 'WS-1');
});
