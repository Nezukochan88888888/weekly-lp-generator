import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OpenAIClient,
  mapOpenAIHttpError,
  parseChatCompletion,
  pickOpenAIModel,
  usableChatModels,
} from '../js/openai.js';
import { PROVIDERS } from '../js/config.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function completion(text, finishReason = 'stop') {
  return { choices: [{ message: { role: 'assistant', content: text }, finish_reason: finishReason }] };
}

const BASE = {
  apiKey: 'test-key',
  apiBase: 'https://api.example.com/v1',
  label: 'Example',
  model: 'example-large',
};

test('generateJson posts chat completions with bearer auth and strict json_schema', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(completion('{"a":1}'));
  };
  const client = new OpenAIClient({ ...BASE, preset: PROVIDERS.openrouter, tokenField: 'max_tokens', fetchImpl });
  const json = await client.generateJson({
    system: 'sys',
    prompt: 'hi',
    schema: { type: 'object', properties: { a: { type: 'integer' } }, required: ['a'] },
  });

  assert.deepEqual(json, { a: 1 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.example.com/v1/chat/completions');
  assert.ok(!calls[0].url.includes('test-key'), 'key must not be in the URL');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-key');
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, 'example-large');
  assert.equal(body.messages[0].role, 'system');
  assert.equal(body.messages[0].content, 'sys');
  assert.equal(body.messages[1].role, 'user');
  assert.equal(body.messages[1].content, 'hi');
  assert.equal(body.max_tokens, 16384);
  assert.equal(body.response_format.type, 'json_schema');
  assert.equal(body.response_format.json_schema.strict, true);
  assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
  assert.deepEqual(body.response_format.json_schema.schema.required, ['a']);
});

test('model discovery lists models with bearer auth and auto-picks per preset', async () => {
  const calls = [];
  const models = [
    { id: 'whisper-large-v3' },
    { id: 'llama-guard-4-12b' },
    { id: 'llama-3.1-8b-instant' },
    { id: 'openai/gpt-oss-120b' },
    { id: 'llama-3.3-70b-versatile' },
  ];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return jsonResponse({ object: 'list', data: models });
  };
  const client = new OpenAIClient({ ...BASE, model: '', label: 'Groq', preset: PROVIDERS.groq, fetchImpl });
  const listed = await client.listModels();
  assert.equal(listed.length, models.length);
  assert.equal(calls[0].url, 'https://api.example.com/v1/models');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-key');

  const picked = await client.resolveModel();
  assert.equal(picked, 'openai/gpt-oss-120b');
  assert.equal(client.model, picked);
});

test('pickOpenAIModel prefers free OpenRouter models and newest non-mini Grok', () => {
  const routerModels = [
    { id: 'anthropic/claude-sonnet' },
    { id: 'deepseek/deepseek-chat' },
    { id: 'deepseek/deepseek-chat:free' },
    { id: 'google/gemini-2.5-pro:free' },
    { id: 'something/image-model' },
  ];
  assert.equal(pickOpenAIModel(routerModels, PROVIDERS.openrouter), 'deepseek/deepseek-chat:free');

  const xaiModels = [
    { id: 'grok-3' },
    { id: 'grok-4-mini' },
    { id: 'grok-4' },
    { id: 'grok-2-image' },
  ];
  assert.equal(pickOpenAIModel(xaiModels, PROVIDERS.xai), 'grok-4');
  assert.equal(usableChatModels(xaiModels).includes('grok-2-image'), false);
  assert.equal(pickOpenAIModel([], PROVIDERS.groq), '');
});

test('strict schema rejection downgrades to json_object, then prompt-only JSON', async () => {
  const formats = [];
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    formats.push(body.response_format ? body.response_format.type : 'none');
    if (body.response_format?.type === 'json_schema') {
      return jsonResponse({ error: { message: "Invalid parameter: 'response_format' json_schema is not supported with this model." } }, 400);
    }
    if (body.response_format?.type === 'json_object') {
      return jsonResponse({ error: { message: 'response_format json_object is not supported' } }, 400);
    }
    return jsonResponse(completion('```json\n{"ok":true}\n```'));
  };
  const client = new OpenAIClient({ ...BASE, preset: PROVIDERS.openrouter, fetchImpl });
  const json = await client.generateJson({ system: 's', prompt: 'p', schema: { type: 'object' } });
  assert.deepEqual(json, { ok: true });
  assert.deepEqual(formats, ['json_schema', 'json_object', 'none']);
  assert.equal(client.formatMode, 'none');
});

test('temperature rejection is retried once without temperature', async () => {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    bodies.push(body);
    if ('temperature' in body) {
      return jsonResponse({ error: { message: 'temperature is not supported for this model' } }, 400);
    }
    return jsonResponse(completion('{"ok":true}'));
  };
  const client = new OpenAIClient({ ...BASE, preset: PROVIDERS.xai, fetchImpl });
  const json = await client.generateJson({ system: 's', prompt: 'p', schema: { type: 'object' } });
  assert.deepEqual(json, { ok: true });
  assert.equal(bodies.length, 2);
  assert.ok('temperature' in bodies[0]);
  assert.ok(!('temperature' in bodies[1]));
});

test('http errors map to clear codes and retryability', () => {
  assert.equal(mapOpenAIHttpError(401, { error: { message: 'bad key' } }, { label: 'Groq' }).code, 'invalid-key');
  assert.equal(mapOpenAIHttpError(401, {}).retryable, false);
  const credits = mapOpenAIHttpError(402, { error: { message: 'Insufficient credits' } }, { label: 'OpenRouter' });
  assert.equal(credits.code, 'quota');
  assert.equal(credits.retryable, false);
  assert.match(credits.message, /no remaining credits/i);
  assert.equal(mapOpenAIHttpError(403, {}).code, 'forbidden');
  assert.equal(mapOpenAIHttpError(404, {}).code, 'model-not-found');
  const quota = mapOpenAIHttpError(429, {}, { label: 'Groq' });
  assert.equal(quota.code, 'quota');
  assert.equal(quota.retryable, true);
  assert.equal(mapOpenAIHttpError(503, {}).retryable, true);
  const bad = mapOpenAIHttpError(400, { error: { message: 'bad thing' } }, { label: 'Groq' });
  assert.equal(bad.code, 'bad-request');
  assert.match(bad.message, /Groq rejected the request: bad thing/);
});

test('truncated and filtered completions are reported clearly', async () => {
  const truncated = new OpenAIClient({ ...BASE, fetchImpl: async () => jsonResponse(completion('{"part', 'length')) });
  await assert.rejects(() => truncated.generateJson({ system: 's', prompt: 'p', schema: {} }), /cut off/i);

  const filtered = new OpenAIClient({ ...BASE, label: 'Groq', fetchImpl: async () => jsonResponse(completion('', 'content_filter')) });
  await assert.rejects(() => filtered.generateJson({ system: 's', prompt: 'p', schema: {} }), /filtered/i);

  assert.throws(() => parseChatCompletion({ error: { message: 'model overloaded' } }, { label: 'Groq' }), /Groq returned an error: model overloaded/);
});

test('malformed JSON retries once, then succeeds or fails', async () => {
  let attempts = 0;
  const fetchImpl = async () => {
    attempts += 1;
    if (attempts === 1) return jsonResponse(completion('not json at all'));
    return jsonResponse(completion('{"ok":true}'));
  };
  const client = new OpenAIClient({ ...BASE, retryDelaysMs: [1], fetchImpl });
  assert.deepEqual(await client.generateJson({ system: 's', prompt: 'p', schema: {} }), { ok: true });
  assert.equal(attempts, 2);

  let badAttempts = 0;
  const alwaysBad = new OpenAIClient({
    ...BASE,
    retryDelaysMs: [1],
    fetchImpl: async () => {
      badAttempts += 1;
      return jsonResponse(completion('still not json'));
    },
  });
  await assert.rejects(() => alwaysBad.generateJson({ system: 's', prompt: 'p', schema: {} }), /not valid JSON/i);
  assert.equal(badAttempts, 2);
});

test('missing key, timeout and image requests fail with typed errors', async () => {
  const noKey = new OpenAIClient({ ...BASE, apiKey: '', fetchImpl: async () => jsonResponse(completion('{}')) });
  await assert.rejects(() => noKey.generateJson({ system: 's', prompt: 'p', schema: {} }), (error) => error.code === 'missing-key');

  const slow = new OpenAIClient({
    ...BASE,
    requestTimeoutMs: 15,
    fetchImpl: (url, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }),
  });
  await assert.rejects(() => slow.generateJson({ system: 's', prompt: 'p', schema: {} }), (error) => error.code === 'timeout');

  const image = new OpenAIClient({ ...BASE });
  assert.equal(image.kind, 'openai');
  await assert.rejects(() => image.generateImage({ prompt: 'x' }), (error) => error.code === 'no-image-model');
});
