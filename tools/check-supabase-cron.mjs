#!/usr/bin/env node
// Vercel Cron: test fail-closed auth, no-write requests, success/failure, schedule.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GET } from '../api/cron/supabase-health.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
assert.equal(config.buildCommand, 'npm run check');
assert.equal(config.outputDirectory, '.');
assert.deepEqual(config.crons, [{ path: '/api/cron/supabase-health', schedule: '15 7 * * *' }]);
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
assert.equal(pkg.scripts['check:cron'], 'node tools/check-supabase-cron.mjs');

const oldSecret = process.env.CRON_SECRET;
const oldKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const oldFetch = globalThis.fetch;
const secret = 'secure-synthetic-test-secret-0123456789-abcdefghijk';
const key = 'sb_publishable_test_key_is_not_a_credential';
const calls = [];
const makeReq = (token, method = 'GET') => new Request('https://domacnost-plus.vercel.app/api/cron/supabase-health', {
  method,
  headers: token ? { Authorization: 'Bearer ' + token } : {}
});
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  calls.push({ url, init });
  assert.equal(url.host, 'hyyehcskthqmncqlechi.supabase.co');
  assert.equal(init.method, 'GET');
  assert.equal(init.headers.apikey, key);
  assert.equal(init.cache, 'no-store');
  assert.equal(url.searchParams.get('select'), 'id');
  assert.equal(url.searchParams.get('limit'), '1');
  return Response.json([]);
};
const logs = { error: console.error, info: console.info };
console.error = () => {}; console.info = () => {};
try {
  delete process.env.CRON_SECRET;
  process.env.SUPABASE_PUBLISHABLE_KEY = key;
  assert.equal((await GET(makeReq(secret))).status, 503);
  assert.equal(calls.length, 0, 'Bez secret nesmí existovat dotaz do databáze');

  process.env.CRON_SECRET = secret;
  assert.equal((await GET(makeReq('wrong'))).status, 401);
  assert.equal((await GET(makeReq(null))).status, 401);
  assert.equal((await GET(makeReq(secret, 'POST'))).status, 405);
  assert.equal(calls.length, 0, 'Neautorizovaný přístup nesmí číst databázi');

  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  assert.equal((await GET(makeReq(secret))).status, 503);
  assert.equal(calls.length, 0);

  process.env.SUPABASE_PUBLISHABLE_KEY = key;
  const good = await GET(makeReq(secret));
  assert.equal(good.status, 200);
  assert.deepEqual(await good.json(), { ok: true, reads: 3 });
  assert.deepEqual(calls.map(x => x.url.pathname), [
    '/rest/v1/households', '/rest/v1/profiles', '/rest/v1/household_notes'
  ]);
  assert.equal(good.headers.get('cache-control'), 'no-store, max-age=0');
  calls.length = 0;
  globalThis.fetch = async () => new Response('unavailable', { status: 503 });
  const bad = await GET(makeReq(secret));
  assert.equal(bad.status, 502);
  assert.deepEqual(await bad.json(), { ok: false });
} finally {
  if (oldSecret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = oldSecret;
  if (oldKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = oldKey;
  globalThis.fetch = oldFetch;
  console.error = logs.error; console.info = logs.info;
}
console.log('OK: Vercel Cron 07:15 UTC, auth fail-closed, 3× RLS GET, žádný zápis a chyby bez úniku dat.');
