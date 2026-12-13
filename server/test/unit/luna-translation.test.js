import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const { createLunaSession } = await import('../../services/lunaTranslation.service.js');

async function createMockLunaServer(onConnection) {
  const server = createServer();
  const webSocketServer = new WebSocketServer({ server });
  webSocketServer.on('connection', onConnection);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    endpoint: `ws://127.0.0.1:${address.port}`,
    close: async () => {
      await new Promise((resolve) => webSocketServer.close(resolve));
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test('Luna session authenticates server-side and streams PCM16 before finishing', async (t) => {
  const receivedFrames = [];
  let startPayload;
  const mock = await createMockLunaServer((ws, request) => {
    assert.equal(request.headers['x-api-key'], 'test-luna-key');
    assert.equal(request.headers.authorization, undefined);
    ws.once('message', (data, isBinary) => {
      assert.equal(isBinary, false);
      startPayload = JSON.parse(data.toString());
      ws.send(JSON.stringify({ type: 'session_opened', request_id: 'mock-request' }));
      ws.send(JSON.stringify({ type: 'started' }));
      ws.on('message', (frame, binary) => {
        if (binary) {
          receivedFrames.push(Buffer.from(frame));
          return;
        }
        if (JSON.parse(frame.toString()).action === 'finish') {
          ws.send(JSON.stringify({ type: 'translation', text: 'Hello.' }));
          ws.send(JSON.stringify({ type: 'translation_complete', text: 'Hello.' }));
          ws.send(JSON.stringify({ type: 'completed' }));
        }
      });
    });
  });
  t.after(mock.close);

  const session = createLunaSession({
    apiKey: 'test-luna-key',
    endpoint: mock.endpoint,
    sourceLanguage: 'en',
    targetLanguage: 'zh',
  });
  await session.ready;
  session.sendAudio(Buffer.from([0, 0, 1, 0]));
  session.finish();
  const result = await session.completion;

  assert.deepEqual(startPayload, {
    action: 'start',
    source_lang: 'en',
    target_lang: 'zh',
    enable_tts: false,
    enable_vad: false,
  });
  assert.deepEqual(receivedFrames, [Buffer.from([0, 0, 1, 0])]);
  assert.equal(result.translation, 'Hello.');
  assert.equal(result.requestId, 'mock-request');
});

test('Luna session rejects unsupported Bengali language pairs before connecting', () => {
  assert.throws(
    () => createLunaSession({
      apiKey: 'test-luna-key',
      endpoint: 'wss://example.test/translate',
      sourceLanguage: 'bn',
      targetLanguage: 'en',
    }),
    /Luna-supported source language/
  );
});

test('Luna session rejects oversized audio frames', async (t) => {
  const mock = await createMockLunaServer((ws) => {
    ws.once('message', () => ws.send(JSON.stringify({ type: 'started' })));
  });
  t.after(mock.close);

  const session = createLunaSession({
    apiKey: 'test-luna-key',
    endpoint: mock.endpoint,
    sourceLanguage: 'en',
    targetLanguage: 'zh',
  });
  await session.ready;
  assert.throws(() => session.sendAudio(Buffer.alloc(32002)), /no larger than one second/);
  session.close();
});
