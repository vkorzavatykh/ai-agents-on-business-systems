import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Results are recorded together with the versions they were observed on. This test fails when the
// checks run on another Node.js version, so a result can't quietly come from a different runtime.
test('the checks run on the Node.js version pinned in .nvmrc', async () => {
  const pinned: string = (await readFile(new URL('../.nvmrc', import.meta.url), 'utf8')).trim();

  assert.equal(process.versions.node, pinned);
});
