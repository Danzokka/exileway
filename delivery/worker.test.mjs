import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const FILES = {
  'latest.json': '{"version":"0.2.2"}',
  'v0.2.1/exileway-setup.exe': 'old',
  'v0.2.2/exileway-setup.exe': '0123456789',
  'v0.2.2/exileway-setup.exe.sig': 'signature',
  'v0.2.2/notes.md': '- Novo',
  'v0.2.2/latest.json': '{}',
  'secret.txt': 'x',
};

// só tem get e head: qualquer escrita ou listagem do Worker quebraria o teste
function bucket(files) {
  const describe = key => key in files ? { size: files[key].length, httpEtag: `"${key}"` } : null;
  return {
    head: async key => describe(key),
    async get(key, { range } = {}) {
      const object = describe(key);
      if (!object) return null;
      const asked = range?.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
      const offset = asked ? +asked[1] : 0, end = asked?.[2] ? Math.min(+asked[2] + 1, object.size) : object.size;
      if (offset >= object.size) throw new Error('get: The requested range is not satisfiable (10039)');
      return { ...object, range: { offset, length: end - offset }, body: files[key].slice(offset, end), json: async () => JSON.parse(files[key]) };
    },
  };
}
const ask = (path, options, files = FILES) => worker.fetch(new Request(`https://example.test${path}`, options), { BUCKET: bucket(files) });

test('each known name has its type and its cache', async () => {
  for (const [path, body, type, cache] of [
    ['/latest.json', '{"version":"0.2.2"}', 'application/json; charset=utf-8', 'public, max-age=60'],
    ['/exileway-setup.exe', '0123456789', 'application/octet-stream', 'public, max-age=60'],
    ['/v0.2.1/exileway-setup.exe', 'old', 'application/octet-stream', 'public, max-age=31536000, immutable'],
    ['/v0.2.2/exileway-setup.exe.sig', 'signature', 'text/plain; charset=utf-8', 'public, max-age=31536000, immutable'],
    ['/v0.2.2/notes.md', '- Novo', 'text/markdown; charset=utf-8', 'public, max-age=31536000, immutable'],
  ]) {
    const answer = await ask(path);
    assert.deepEqual([answer.status, await answer.text(), answer.headers.get('Content-Type'), answer.headers.get('Cache-Control')], [200, body, type, cache], path);
  }
});

test('any other name is not found, even when it is in the bucket', async () => {
  for (const path of ['/', '/secret.txt', '/v0.2.2/', '/v0.2.2/latest.json', '/v0.2.2/other.exe', '/x/latest.json', '/v9.9.9/exileway-setup.exe', '/v0.2.2%2Fexileway-setup.exe']) {
    const answer = await ask(path);
    assert.deepEqual([answer.status, answer.headers.get('Cache-Control')], [404, 'no-store'], path);
  }
  for (const path of ['/latest.json', '/exileway-setup.exe']) assert.equal((await ask(path, {}, {})).status, 404, path);
});

test('nothing but reading is accepted', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const answer = await ask('/latest.json', { method });
    assert.deepEqual([answer.status, answer.headers.get('Allow')], [405, 'GET, HEAD'], method);
  }
});

test('HEAD tells the size and sends no body', async () => {
  const answer = await ask('/exileway-setup.exe', { method: 'HEAD' });
  assert.deepEqual([answer.status, answer.headers.get('Content-Length'), await answer.text()], [200, '10', '']);
});

test('a download can continue from where it stopped', async () => {
  const part = await ask('/exileway-setup.exe', { headers: { Range: 'bytes=4-' } });
  assert.deepEqual([part.status, part.headers.get('Content-Range'), await part.text()], [206, 'bytes 4-9/10', '456789']);
  const beyond = await ask('/exileway-setup.exe', { headers: { Range: 'bytes=10-' } });
  assert.deepEqual([beyond.status, beyond.headers.get('Content-Range')], [416, 'bytes */10']);
  const conditional = await ask('/exileway-setup.exe', { headers: { Range: 'bytes=4-', 'If-Range': '"old"' } });
  assert.deepEqual([conditional.status, await conditional.text()], [200, '0123456789']);
});
