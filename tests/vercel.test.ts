import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';

async function bundlesAnalytics() {
  const result = await build({ logLevel: 'silent', build: { write: false } });
  assert.ok('output' in result);
  return result.output.some(
    (file) => file.type === 'chunk' && file.code.includes('/_vercel/insights/script.js'),
  );
}

test('only Vercel builds include the analytics script', async (t) => {
  const previous = process.env.VERCEL;
  t.after(() => {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  });

  delete process.env.VERCEL;
  assert.equal(await bundlesAnalytics(), false);

  process.env.VERCEL = '1';
  assert.equal(await bundlesAnalytics(), true);
});
