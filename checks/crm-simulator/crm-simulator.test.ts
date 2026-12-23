import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startCrmSimulator, type Change, type CrmSimulator } from './crm-simulator.ts';

const change: Change = { customerId: 'customer-1', discountPercent: 15 };

async function startCrm(t: TestContext): Promise<CrmSimulator> {
  const crm = await startCrmSimulator();
  t.after(() => crm.close());
  return crm;
}

function send(crm: CrmSimulator, body: string, path = '/changes'): Promise<Response> {
  return fetch(crm.url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

/** Runs send-change.ts as a separate process, as a worker would run, and returns its exit code. */
async function runWorker(crm: CrmSimulator): Promise<unknown> {
  const script = fileURLToPath(new URL('./send-change.ts', import.meta.url));
  const worker = spawn(process.execPath, [script, crm.url, JSON.stringify(change)], {
    stdio: 'ignore',
    timeout: 10_000,
  });
  const [exitCode] = await once(worker, 'exit');
  return exitCode;
}

test('a change is applied, and the caller gets the stored change back', async (t) => {
  const crm = await startCrm(t);

  const response = await send(crm, JSON.stringify(change));

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { sequence: 1, ...change });
  assert.equal(crm.requestCount(), 1);
  assert.deepEqual(crm.appliedChanges(), [{ sequence: 1, ...change }]);
});

test('a request that is not a valid change is counted but not applied', async (t) => {
  const crm = await startCrm(t);
  const invalid = [
    'not JSON',
    '[]',
    JSON.stringify({ discountPercent: 15 }),
    JSON.stringify({ customerId: 'customer-1', discountPercent: 101 }),
  ];

  for (const body of invalid) {
    const response = await send(crm, body);
    assert.equal(response.status, 400, body);
    await response.text();
  }

  assert.equal(crm.requestCount(), invalid.length);
  assert.deepEqual(crm.appliedChanges(), []);
});

test('only POST /changes counts as a write request', async (t) => {
  const crm = await startCrm(t);

  const read = await fetch(`${crm.url}/changes`);
  const elsewhere = await send(crm, JSON.stringify(change), '/customers');

  assert.equal(read.status, 404);
  assert.equal(elsewhere.status, 404);
  assert.equal(crm.requestCount(), 0);
  assert.deepEqual(crm.appliedChanges(), []);
});

test('a lost response: the change is applied, and the caller gets no answer', async (t) => {
  const crm = await startCrm(t);
  crm.loseNextResponse();

  await assert.rejects(send(crm, JSON.stringify(change)), TypeError);

  assert.equal(crm.requestCount(), 1);
  assert.deepEqual(crm.appliedChanges(), [{ sequence: 1, ...change }]);

  // Only that one response is lost: the next request is answered.
  const next = await send(crm, JSON.stringify(change));
  assert.equal(next.status, 201);
  assert.deepEqual(await next.json(), { sequence: 2, ...change });
});

test('the stored changes outlive the worker that sent them', async (t) => {
  const crm = await startCrm(t);

  // The first worker sends the change, gets no answer and dies.
  crm.loseNextResponse();
  assert.equal(await runWorker(crm), 1);
  assert.equal(crm.requestCount(), 1);
  assert.deepEqual(crm.appliedChanges(), [{ sequence: 1, ...change }]);

  // A new worker process knows nothing about the first one and sends the same change again. The
  // simulator has no way to recognise the repeat, so it applies the change a second time.
  assert.equal(await runWorker(crm), 0);
  assert.equal(crm.requestCount(), 2);
  assert.deepEqual(crm.appliedChanges(), [
    { sequence: 1, ...change },
    { sequence: 2, ...change },
  ]);
});
