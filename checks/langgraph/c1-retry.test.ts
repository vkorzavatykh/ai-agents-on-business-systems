import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { startCrmSimulator, type Change } from '../crm-simulator/crm-simulator.ts';
import { runScript } from '../support/run-script.ts';
import { openDiscountWorkflow, run } from './discount-workflow.ts';

// C1, the run without protection. The CRM stores a change and its response is lost. The worker dies, a
// new worker resumes the workflow from its saved state and writes again. Nothing tells the CRM that the
// second request repeats the first.

const change: Change = { customerId: 'customer-1', discountPercent: 15 };

async function setUp(t: TestContext) {
  const crm = await startCrmSimulator();
  t.after(() => crm.close());

  const directory = await mkdtemp(join(tmpdir(), 'c1-retry-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const checkpointFile = join(directory, 'checkpoints.sqlite');

  /** Runs the workflow in a worker process of its own and reports the steps that process executed. */
  async function runWorker(mode: 'start' | 'resume') {
    const worker = await runScript(new URL('./worker.ts', import.meta.url), [
      mode,
      crm.url,
      checkpointFile,
    ]);
    return { ...worker, steps: worker.stdout.split('\n').filter((line) => line !== '') };
  }

  /** Reads the state of the run from the checkpoint file, in this process. */
  async function savedState() {
    const workflow = openDiscountWorkflow({ crmUrl: crm.url, checkpointFile });
    try {
      const { next, values } = await workflow.graph.getState(run);
      return { next, values };
    } finally {
      workflow.close();
    }
  }

  return { crm, runWorker, savedState };
}

test('C1 baseline: with no failure there is one attempt and one stored change', async (t) => {
  const { crm, runWorker, savedState } = await setUp(t);

  const worker = await runWorker('start');

  assert.equal(worker.exitCode, 0, worker.stderr);
  assert.deepEqual(worker.steps, ['draft', 'write']);
  assert.equal(crm.requestCount(), 1);
  assert.deepEqual(crm.appliedChanges(), [{ sequence: 1, ...change }]);
  assert.deepEqual(await savedState(), {
    next: [],
    values: { customerId: 'customer-1', change, stored: { sequence: 1, ...change } },
  });
});

test('C1 without protection: the resumed workflow writes again, and the CRM stores the change twice', async (t) => {
  const { crm, runWorker, savedState } = await setUp(t);

  // Attempt 1. The CRM stores the change, the response is lost, and the worker process dies.
  crm.loseNextResponse();
  const first = await runWorker('start');

  assert.equal(first.exitCode, 1, first.stderr);
  assert.match(first.stderr, /fetch failed/);
  assert.deepEqual(first.steps, ['draft', 'write']);
  assert.equal(crm.requestCount(), 1);
  assert.deepEqual(crm.appliedChanges(), [{ sequence: 1, ...change }]);

  // What the dead worker left behind: the draft is saved, the write is the next step, and the run
  // holds no answer from the CRM.
  assert.deepEqual(await savedState(), {
    next: ['write'],
    values: { customerId: 'customer-1', change },
  });

  // Attempt 2. A new process resumes from the saved state: it does not draft again, it writes again.
  const second = await runWorker('resume');

  assert.equal(second.exitCode, 0, second.stderr);
  assert.deepEqual(second.steps, ['write']);

  // Two attempts, two stored changes. The run itself finished and knows about the second one only.
  assert.equal(crm.requestCount(), 2);
  assert.deepEqual(crm.appliedChanges(), [
    { sequence: 1, ...change },
    { sequence: 2, ...change },
  ]);
  assert.deepEqual(await savedState(), {
    next: [],
    values: { customerId: 'customer-1', change, stored: { sequence: 2, ...change } },
  });
});
