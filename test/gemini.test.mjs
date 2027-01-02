import test from 'node:test';
import assert from 'node:assert/strict';
import { GeminiClient, mapHttpError } from '../js/gemini.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function candidate(text, finishReason = 'STOP') {
  return { candidates: [{ content: { parts: [{ text }] }, finishReason }] };
}

test('generateJson sends the key in a header, never in the URL', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(candidate('{"a":1}'));
  };
  const client = new GeminiClient({ apiKey: 'test-key', model: 'gemini-test-flash', fetchImpl });
  const json = await client.generateJson({ system: 'sys', prompt: 'hi', schema: { type: 'object' } });

  assert.deepEqual(json, { a: 1 });
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].url.includes('test-key'), 'key must not be in the URL');
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-key');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.equal(body.systemInstruction.parts[0].text, 'sys');
  assert.equal(body.contents[0].parts[0].text, 'hi');
});

test('retries retryable errors and then succeeds', async () => {
  let attempts = 0;
  const fetchImpl = async () => {
    attempts += 1;
    if (attempts === 1) {
      return jsonResponse({ error: { message: 'rate limited', status: 'RESOURCE_EXHAUSTED' } }, 429);
    }
    return jsonResponse(candidate('{"ok":true}'));
  };
  const client = new GeminiClient({
    apiKey: 'k',
    model: 'gemini-test-flash',
    fetchImpl,
    retryDelaysMs: [1],
  });
  const json = await client.generateJson({ system: 's', prompt: 'p', schema: {} });
  assert.deepEqual(json, { ok: true });
  assert.equal(attempts, 2);
});

test('invalid key maps to a clear, non-retryable error', () => {
  const error = mapHttpError(400, {
    error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' },
  });
  assert.equal(error.code, 'invalid-key');
  assert.match(error.message, /not valid/i);
  assert.equal(error.retryable, false);
});

test('quota and server errors are retryable', () => {
  assert.equal(mapHttpError(429, {}).retryable, true);
  assert.equal(mapHttpError(503, {}).retryable, true);
});

test('truncated output is reported, not silently accepted', async () => {
  const fetchImpl = async () => jsonResponse(candidate('{"partial":', 'MAX_TOKENS'));
  const client = new GeminiClient({ apiKey: 'k', model: 'gemini-test-flash', fetchImpl });
  await assert.rejects(
    () => client.generateJson({ system: 's', prompt: 'p', schema: {} }),
    /cut off/i
  );
});

test('model discovery prefers a stable flash model', async () => {
  const models = [
    { name: 'models/gemini-2.0-pro', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-9.5-flash-preview', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
  ];
  const fetchImpl = async () => jsonResponse({ models });
  const client = new GeminiClient({ apiKey: 'k', fetchImpl });
  const model = await client.resolveModel();
  assert.equal(model, 'gemini-2.5-flash');
});

function hangingFetch() {
  return (url, options) =>
    new Promise((resolve, reject) => {
      if (options?.signal) {
        options.signal.addEventListener('abort', () =>
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        );
      }
    });
}

test('a stalled request times out with a clear, non-retryable error', async () => {
  let calls = 0;
  const hang = hangingFetch();
  const client = new GeminiClient({
    apiKey: 'k',
    model: 'gemini-test-flash',
    fetchImpl: (url, options) => {
      calls += 1;
      return hang(url, options);
    },
    requestTimeoutMs: 20,
    retryDelaysMs: [1, 1],
  });
  await assert.rejects(
    () => client.generateJson({ system: 's', prompt: 'p', schema: {} }),
    (error) => error.code === 'timeout' && /took too long/i.test(error.message)
  );
  assert.equal(calls, 1, 'a timeout must not be retried');
});

test('cancel aborts the in-flight request', async () => {
  const client = new GeminiClient({
    apiKey: 'k',
    model: 'gemini-test-flash',
    fetchImpl: hangingFetch(),
    requestTimeoutMs: 60000,
    retryDelaysMs: [1],
  });
  const pending = client.generateJson({ system: 's', prompt: 'p', schema: {} });
  while (!client.activeController) await new Promise((resolve) => setTimeout(resolve, 1));
  client.cancel();
  await assert.rejects(pending, (error) => error.code === 'cancelled');
  assert.equal(client.activeController, null);
});

test('thinking budget is sent only when configured', async () => {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse(candidate('{"a":1}'));
  };
  const withThinking = new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl, thinkingBudget: 0 });
  await withThinking.generateJson({ system: 's', prompt: 'p', schema: {} });
  assert.deepEqual(bodies[0].generationConfig.thinkingConfig, { thinkingBudget: 0 });

  const withoutThinking = new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl });
  await withoutThinking.generateJson({ system: 's', prompt: 'p', schema: {} });
  assert.equal(bodies[1].generationConfig.thinkingConfig, undefined);
});

test('model discovery prefers stable flash-lite among similar versions', async () => {
  const models = [
    { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-carbon', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.8-flash-lite', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-4-argon', supportedGenerationMethods: ['generateContent'] },
  ];
  const client = new GeminiClient({ apiKey: 'k', fetchImpl: async () => jsonResponse({ models }) });
  assert.equal(await client.resolveModel(), 'gemini-3.8-flash-lite');
});

test('a model that rejects the thinking budget is retried without it', async () => {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    if (bodies.length === 1) {
      return jsonResponse({ error: { message: 'Thinking budget is not supported for this model.' } }, 400);
    }
    return jsonResponse(candidate('{"a":1}'));
  };
  const client = new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl, thinkingBudget: 0 });
  const json = await client.generateJson({ system: 's', prompt: 'p', schema: {} });
  assert.deepEqual(json, { a: 1 });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].generationConfig.thinkingConfig, undefined);
});

test('a generic 400 from a thinking budget is retried without it', async () => {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    if (bodies.length === 1) {
      return jsonResponse(
        { error: { message: 'Request contains an invalid argument.', status: 'INVALID_ARGUMENT' } },
        400
      );
    }
    return jsonResponse(candidate('{"a":1}'));
  };
  const client = new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl, thinkingBudget: 0 });
  assert.deepEqual(await client.generateJson({ system: 's', prompt: 'p', schema: {} }), { a: 1 });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].generationConfig.thinkingConfig.thinkingBudget, 0);
  assert.equal(bodies[1].generationConfig.thinkingConfig, undefined);
});

test('malformed JSON is retried only once', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return jsonResponse(candidate('not json at all'));
  };
  const client = new GeminiClient({
    apiKey: 'k',
    model: 'm',
    fetchImpl,
    retryDelaysMs: [1, 1, 1],
  });
  await assert.rejects(
    () => client.generateJson({ system: 's', prompt: 'p', schema: {} }),
    /not valid JSON/i
  );
  assert.equal(calls, 2);
});

test('generateImage returns a data URI from the inline image part', async () => {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    return jsonResponse({
      candidates: [
        {
          content: {
            parts: [{ text: 'here you go' }, { inlineData: { mimeType: 'image/png', data: 'aGk=' } }],
          },
          finishReason: 'STOP',
        },
      ],
    });
  };
  const client = new GeminiClient({ apiKey: 'k', fetchImpl });
  client.imageModel = 'gemini-test-image';
  const uri = await client.generateImage({ prompt: 'draw a cat' });
  assert.equal(uri, 'data:image/png;base64,aGk=');
  assert.deepEqual(bodies[0].generationConfig.responseModalities, ['TEXT', 'IMAGE']);
  assert.equal(bodies[0].generationConfig.responseSchema, undefined);
});

test('generateImage reports a response without an image', async () => {
  const fetchImpl = async () => jsonResponse(candidate('just text'));
  const client = new GeminiClient({ apiKey: 'k', fetchImpl });
  client.imageModel = 'gemini-test-image';
  await assert.rejects(() => client.generateImage({ prompt: 'x' }), /no illustration/i);
});

test('image model discovery picks an image-capable model and tolerates none', async () => {
  const models = [
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-2.5-flash-image-preview', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/imagen-4.0', supportedGenerationMethods: ['predict'] },
  ];
  const withImage = new GeminiClient({ apiKey: 'k', fetchImpl: async () => jsonResponse({ models }) });
  assert.equal(await withImage.resolveImageModel(), 'gemini-2.5-flash-image-preview');

  const withoutImage = new GeminiClient({
    apiKey: 'k',
    fetchImpl: async () => jsonResponse({ models: [models[0]] }),
  });
  assert.equal(await withoutImage.resolveImageModel(), '');
});
