import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProbe } from '@vivisect/probe';
import { runConcurrentCheckoutScenario } from '../src/runner.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUTOPSY_PATH = resolve(__dirname, '../../../.vivisect/latest-autopsy.json');

test('two concurrent orders for the final stock unit must accept at most one and keep stock >= 0', async () => {
  const probe = createProbe({ autopsyPath: AUTOPSY_PATH });
  const outcome = await runConcurrentCheckoutScenario(probe);

  assert.equal(
    outcome.acceptedCount,
    1,
    `Expected exactly 1 accepted order, got ${outcome.acceptedCount} (finalStock=${outcome.finalStock})`
  );
  assert.equal(
    outcome.rejectedCount,
    1,
    `Expected 1 cleanly rejected order, got ${outcome.rejectedCount}`
  );
  assert.equal(
    outcome.finalStock,
    0,
    `Expected final stock to be 0, got ${outcome.finalStock}`
  );
});
