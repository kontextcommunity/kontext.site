import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';

const url = 'https://kontext.example/download/plugin';
const fileHeaders = {
  'Content-Type': 'application/zip',
  'Content-Disposition': 'attachment; filename="plugin.zip"',
};

async function withUpstream(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try { await run(); } finally { globalThis.fetch = original; }
}

test('streams the original file and filename without a redirect', async () => {
  await withUpstream(async () => new Response('plugin bytes', { headers: fileHeaders }), async () => {
    const response = await worker.fetch(new Request(url), {});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Disposition'), fileHeaders['Content-Disposition']);
    assert.equal(response.headers.get('Location'), null);
    assert.equal(await response.text(), 'plugin bytes');
  });
});

test('HEAD checks availability without downloading a body', async () => {
  await withUpstream(async (_, options) => {
    assert.equal(options.method, 'HEAD');
    return new Response(null, { headers: fileHeaders });
  }, async () => {
    const response = await worker.fetch(new Request(url, { method: 'HEAD' }), {});
    assert.equal(response.status, 200);
    assert.equal(response.body, null);
    assert.equal(response.headers.get('Content-Disposition'), fileHeaders['Content-Disposition']);
  });
});

test('Google login and confirmation pages are not served as downloads', async () => {
  await withUpstream(async () => new Response('<html>Sign in</html>', {
    headers: { 'Content-Type': 'text/html' },
  }), async () => {
    const response = await worker.fetch(new Request(url), {});
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('Content-Disposition'), null);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match((await response.json()).error, /unavailable/);
  });
});

test('Google error responses are not served as plugin files', async () => {
  await withUpstream(async () => new Response('Quota exceeded', { status: 429, headers: fileHeaders }), async () => {
    const response = await worker.fetch(new Request(url), {});
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('Content-Disposition'), null);
  });
});

test('upstream network failures return a controlled error', async () => {
  await withUpstream(async () => { throw new Error('Network unavailable'); }, async () => {
    const response = await worker.fetch(new Request(url), {});
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /unavailable/);
  });
});

test('request parameters and credentials cannot change the download source', async () => {
  await withUpstream(async (source, options) => {
    assert.equal(new URL(source).searchParams.get('id'), '1ViFZX1mBCk_Pmbyh4Zfs2Mbcj6rzQWiA');
    assert.equal(new URL(source).hostname, 'drive.usercontent.google.com');
    assert.equal(options.headers, undefined);
    return new Response('plugin', { headers: fileHeaders });
  }, async () => {
    const response = await worker.fetch(new Request(`${url}?url=https://other.example/file&id=other`, {
      headers: { Cookie: 'private=session', Authorization: 'Bearer private-token' },
    }), {});
    assert.equal(response.status, 200);
    await response.body.cancel();
  });
});

test('other URLs continue to use static assets', async () => {
  const request = new Request('https://kontext.example/stage/plug/');
  const response = await worker.fetch(request, {
    ASSETS: { fetch: async input => { assert.equal(input, request); return new Response('site'); } },
  });
  assert.equal(await response.text(), 'site');
});

test('unsupported download methods are rejected', async () => {
  const response = await worker.fetch(new Request(url, { method: 'POST' }), {});
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('Allow'), 'GET, HEAD');
});
