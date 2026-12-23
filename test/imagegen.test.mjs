import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearIllustrationCache,
  generateSlideImages,
  hfSpaceImageProvider,
  slideIllustrationPrompt,
} from '../js/imagegen.js';

const plan = {
  meta: {
    gradeLevel: '4',
    gradeLabel: 'Grade 4',
    subject: 'Araling Panlipunan',
    topic: 'Relatibong Lokasyon ng Pilipinas',
    language: 'Filipino',
  },
  days: ['Monday'],
};

const slide = {
  day: 'Monday',
  type: 'content',
  layout: 'bullets',
  title: 'Seas Around the Philippines',
  bullets: ['Philippine Sea: east'],
  worksheetCode: 'WS-2',
};

test('illustration prompt is grounded in the slide and the lesson details', () => {
  const prompt = slideIllustrationPrompt({ plan, slide });
  assert.match(prompt, /Relatibong Lokasyon ng Pilipinas/);
  assert.match(prompt, /Seas Around the Philippines/);
  assert.match(prompt, /Philippine Sea: east/);
  assert.match(prompt, /WS-2/);
  assert.match(prompt, /Grade 4/);
  assert.match(prompt, /no text/i);
  assert.match(prompt, /semantically specific/i);
  assert.match(prompt, /generic globe/i);
});

test('generateSlideImages fills images and reuses the cache', async () => {
  clearIllustrationCache();
  let calls = 0;
  const client = {
    resolveImageModel: async () => 'image-model',
    generateImage: async () => {
      calls += 1;
      return 'data:image/png;base64,aGk=';
    },
  };
  const slides = [slide, { ...slide, title: 'Other slide' }];
  const first = await generateSlideImages({ client, plan, slides });
  assert.equal(calls, 2);
  assert.ok(first.every((entry) => entry.image.startsWith('data:image/')));

  const second = await generateSlideImages({ client, plan, slides });
  assert.equal(calls, 2, 'cached prompts must not be paid for twice');
  assert.equal(second[0].image, first[0].image);
});

test('a failed illustration keeps the built-in art and the loop continues', async () => {
  clearIllustrationCache();
  const client = {
    resolveImageModel: async () => 'image-model',
    generateImage: async () => {
      throw new Error('quota');
    },
  };
  const out = await generateSlideImages({ client, plan, slides: [slide] });
  assert.equal(out.length, 1);
  assert.equal(out[0].image, undefined);
});

test('a quota error stops the run instead of trying every slide', async () => {
  clearIllustrationCache();
  let calls = 0;
  const client = {
    resolveImageModel: async () => 'image-model',
    generateImage: async () => {
      calls += 1;
      const error = new Error('quota');
      error.code = 'quota';
      throw error;
    },
  };
  const slides = [slide, { ...slide, title: 'Second' }, { ...slide, title: 'Third' }];
  const out = await generateSlideImages({ client, plan, slides });
  assert.equal(calls, 1);
  assert.equal(out.length, 3);
  assert.ok(out.every((entry) => entry.image === undefined));
});

test('no image model means no request at all', async () => {
  const client = {
    resolveImageModel: async () => '',
    generateImage: async () => {
      throw new Error('must not be called');
    },
  };
  const out = await generateSlideImages({ client, plan, slides: [slide] });
  assert.deepEqual(out, [slide]);
});

test('the free FLUX space provider parses the Gradio job stream', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith('/gradio_api/call/infer')) {
      return new Response(JSON.stringify({ event_id: 'e1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (String(url).includes('/call/infer/e1')) {
      return new Response(
        'event: complete\ndata: [{"url": "https://space.example/gradio_api/file=/tmp/image.webp", "path": "/tmp/image.webp"}, 0]\n',
        { status: 200 }
      );
    }
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { 'Content-Type': 'image/webp' },
    });
  };
  const provider = hfSpaceImageProvider({ fetchImpl, spaceId: 'black-forest-labs/FLUX.1-schnell' });
  const uri = await provider.generate('a cat');
  assert.equal(uri, 'data:image/webp;base64,AQID');
  assert.equal(calls[0], 'https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer');
  assert.match(calls[1], /\/gradio_api\/call\/infer\/e1$/);
  assert.equal(calls[2], 'https://space.example/gradio_api/file=/tmp/image.webp');
});

test('providers are tried in order until one succeeds', async () => {
  clearIllustrationCache();
  const tried = [];
  const failing = {
    id: 'a',
    available: async () => true,
    generate: async () => {
      tried.push('a');
      const error = new Error('quota');
      error.code = 'quota';
      throw error;
    },
  };
  const working = {
    id: 'b',
    available: async () => true,
    generate: async () => {
      tried.push('b');
      return 'data:image/png;base64,aGk=';
    },
  };
  const out = await generateSlideImages({ providers: [failing, working], plan, slides: [slide] });
  assert.deepEqual(tried, ['a', 'b']);
  assert.ok(out[0].image.startsWith('data:image/'));
});
