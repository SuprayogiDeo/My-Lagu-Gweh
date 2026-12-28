import assert from 'node:assert/strict';
import worker from '../../.cloudflare/cutube-stream-worker.mjs';

const APP_ORIGIN = 'https://suprayogideo.github.io';
const CATALOG_URL = 'https://raw.githubusercontent.com/SuprayogiDeo/My-Lagu-Gweh/main/video.json';
const ID = 'drive-file-test-123456';
const cacheStore = new Map();
globalThis.caches = {
  default: {
    async match(key) {
      const value = cacheStore.get(new URL(key.url).href);
      return value ? value.clone() : undefined;
    },
    async put(key, value) {
      cacheStore.set(new URL(key.url).href, value.clone());
    }
  }
};

const originalFetch = globalThis.fetch;
let rangeForwarded = null;
let upstreamMode = 'video';
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.href === CATALOG_URL) {
    return new Response(JSON.stringify([
      { title: 'Video Uji', artist: 'Artis Uji', gdrive_id: ID, video_duration: 125 }
    ]), { headers: { 'Content-Type': 'application/json' } });
  }
  assert.equal(url.hostname, 'drive.google.com', 'Only Google Drive should be requested upstream');
  rangeForwarded = new Headers(init.headers).get('Range');
  if (upstreamMode === 'html') {
    return new Response('<html>Sign in</html>', {
      status: 200, headers: { 'Content-Type': 'text/html' }
    });
  }
  const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
  return new Response(bytes, {
    status: rangeForwarded ? 206 : 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(bytes.length),
      'Accept-Ranges': 'bytes',
      ...(rangeForwarded ? { 'Content-Range': 'bytes 0-7/8' } : {}),
      'Content-Disposition': 'attachment; filename="source.mp4"'
    }
  });
};

const ctx = { waitUntil(promise) { promise.catch(() => {}); } };
try {
  const rangeRequest = new Request('https://worker.example/video?id=' + ID, {
    headers: { Origin: APP_ORIGIN, Range: 'bytes=0-7' }
  });
  const rangeResponse = await worker.fetch(rangeRequest, {}, ctx);
  assert.equal(rangeResponse.status, 206);
  assert.equal(rangeResponse.headers.get('Content-Type'), 'video/mp4');
  assert.equal(rangeResponse.headers.get('Accept-Ranges'), 'bytes');
  assert.equal(rangeResponse.headers.get('Content-Range'), 'bytes 0-7/8');
  assert.match(rangeResponse.headers.get('Content-Disposition') || '', /^inline/);
  assert.equal(rangeResponse.headers.get('Access-Control-Allow-Origin'), APP_ORIGIN);
  assert.equal(rangeForwarded, 'bytes=0-7');
  assert.deepEqual([...new Uint8Array(await rangeResponse.arrayBuffer())], [0,1,2,3,4,5,6,7]);

  const invalidId = await worker.fetch(new Request('https://worker.example/video?id=not-in-catalog'), {}, ctx);
  assert.equal(invalidId.status, 400);

  const unknownId = await worker.fetch(new Request('https://worker.example/video?id=unknown-file-123456'), {}, ctx);
  assert.equal(unknownId.status, 404);

  const forbiddenOrigin = await worker.fetch(new Request('https://worker.example/video?id=' + ID, {
    headers: { Origin: 'https://attacker.example' }
  }), {}, ctx);
  assert.equal(forbiddenOrigin.status, 403);

  const health = await worker.fetch(new Request('https://worker.example/health'), {}, ctx);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  upstreamMode = 'html';
  const signInResponse = await worker.fetch(new Request('https://worker.example/video?id=' + ID), {}, ctx);
  assert.equal(signInResponse.status, 502);
  console.log('CuTube stream Worker unit checks passed.');
} finally {
  globalThis.fetch = originalFetch;
}
