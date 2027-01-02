import test from 'node:test';
import assert from 'node:assert/strict';
import { notebookChat } from '../js/notebook-agent.js';

test('notebook chat uses generateJson and returns a response with citations', async () => {
  const calls = [];
  const provider = {
    async generateJson(args) {
      calls.push(args);
      return {
        response: 'Monday focuses on map reading. [Objectives · Monday]',
        citations: ['[Objectives · Monday]'],
      };
    },
  };

  const result = await notebookChat(
    provider,
    [{ citation: '[Objectives · Monday]', text: 'Read a simple map.' }],
    [{ user: 'Hi', assistant: 'Hello.' }],
    'What are the Monday objectives?'
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].schema.required.includes('response'), true);
  assert.match(calls[0].prompt, /What are the Monday objectives\?/);
  assert.match(calls[0].prompt, /Read a simple map/);
  assert.equal(result.response, 'Monday focuses on map reading. [Objectives · Monday]');
  assert.deepEqual(result.citations, ['[Objectives · Monday]']);
});

test('notebook chat falls back when the model returns an empty response', async () => {
  const provider = {
    async generateJson() {
      return { response: '  ', citations: null };
    },
  };
  const result = await notebookChat(provider, [], [], 'Hello');
  assert.equal(result.response, 'I could not answer that from the plan.');
  assert.deepEqual(result.citations, []);
});
