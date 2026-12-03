const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Execute the browser uploader with a Storage server that requires signed requests.
const source = fs.readFileSync(path.join(__dirname, '../frontend/datasets.js'), 'utf8');
const uploader = source.slice(source.indexOf('  const tusUpload ='), source.indexOf('  const resolveImportDataset ='));
async function run(resume) {
  const config = {id: 'job', bucket: 'private-imports', storage_path: 'imports/test.xlsx',
    token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1cGxvYWQifQ.signature', sha256: 'checksum', upload_endpoint: 'https://storage.example/storage/v1/upload/resumable/sign'};
  const input = new Blob([new Uint8Array(7 * 1024 * 1024)]);
  const sessionUrl = `${config.upload_endpoint}/session`;
  const stored = new Map(resume ? [['eruditio-import-upload:job', JSON.stringify({url: sessionUrl, sha256: config.sha256, size: input.size})]] : []);
  let offset = resume ? 6 * 1024 * 1024 : 0;
  let posts = 0, patches = 0;
  const context = vm.createContext({TextEncoder, btoa, URL, setTimeout,
    localStorage: {getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)},
    fetch: async (url, options) => {
      assert.equal(options.headers['x-signature'], config.token);
      assert.equal(options.credentials, 'omit');
      if (options.method === 'POST') {
        assert.equal(url, config.upload_endpoint);
        assert.ok(new URL(url).pathname.endsWith('/upload/resumable/sign'));
        posts++;
        return {ok: true, headers: new Headers({Location: sessionUrl})};
      }
      assert.equal(options.method, 'HEAD');
      return {ok: true, headers: new Headers({'Upload-Offset': String(offset)})};
    },
    XMLHttpRequest: class {
      constructor() { this.headers = {}; this.upload = {}; }
      open(method, url) { assert.equal(method, 'PATCH'); assert.equal(url, sessionUrl); }
      setRequestHeader(name, value) { this.headers[name] = value; }
      getResponseHeader(name) { assert.equal(name, 'Upload-Offset'); return String(offset); }
      send(chunk) {
        assert.equal(this.headers['x-signature'], config.token);
        assert.equal(Number(this.headers['Upload-Offset']), offset);
        assert.ok(chunk.size <= 6 * 1024 * 1024);
        offset += chunk.size;
        patches++;
        this.status = 204;
        this.onload();
      }
    }
  });
  const upload = vm.runInContext(`${uploader}\ntusUpload`, context);
  await upload(input, config, () => {});
  assert.equal(offset, input.size);
  assert.equal(posts, resume ? 0 : 1);
  assert.equal(patches, resume ? 1 : 2);
}
async function rejectInvalidTokens() {
  const upload = vm.runInNewContext(`${uploader}\ntusUpload`);
  for (const token of [undefined, null, 123, 'sb_secret_private', 'signed-token', 'a.b.', 'a.b.c?token=secret']) {
    await assert.rejects(upload({}, {token}, () => {}), /invalid signed upload token/);
  }
}
Promise.resolve().then(rejectInvalidTokens).then(() => run(false)).then(() => run(true)).then(() => {
  console.log('Excel upload authentication and resume tests passed.');
}).catch(error => { console.error(error); process.exitCode = 1; });
