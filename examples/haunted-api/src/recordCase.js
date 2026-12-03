import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProbe } from '@vivisect/probe';
import { runConcurrentCheckoutScenario } from './runner.js';
import { applyAtomicLockPatch, restoreUnguardedRace } from './patchManager.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../../..');
const AUTOPSY_PATH = resolve(ROOT_DIR, '.vivisect/latest-autopsy.json');
const RECORDED_CASE_PATH = resolve(ROOT_DIR, 'apps/web/src/data/recorded-case.json');

/** Strip machine-specific absolute paths so the recording is portable and anonymous. */
function relativizePaths(text) {
  // Raw path, JSON-escaped backslashes (TAP output), and forward-slash form (file:// URLs)
  const variants = new Set([ROOT_DIR, ROOT_DIR.replace(/\\/g, '\\\\'), ROOT_DIR.replace(/\\/g, '/')]);
  let out = text;
  for (const v of variants) out = out.split(v).join('.');
  return out;
}

function runNodeTestCapture() {
  try {
    const stdout = execFileSync(process.execPath, ['--test', 'test/race.test.js'], {
      cwd: resolve(__dirname, '..'),
      encoding: 'utf8'
    });
    return { passed: true, output: relativizePaths(stdout.trim()) };
  } catch (err) {
    return {
      passed: false,
      output: relativizePaths(`${err.stdout ?? ''}\n${err.stderr ?? ''}`.trim())
    };
  }
}

async function main() {
  // 1. Ensure buggy state first, capture real BEFORE trace and failing test output
  restoreUnguardedRace();
  const probe = createProbe({ autopsyPath: AUTOPSY_PATH });
  const beforeOutcome = await runConcurrentCheckoutScenario(probe, { runType: 'before' });
  const beforeTest = runNodeTestCapture();

  // 2. Apply atomic lock patch, capture real AFTER trace and passing test output
  applyAtomicLockPatch();
  const afterOutcome = await runConcurrentCheckoutScenario(probe, { runType: 'after' });
  const afterTest = runNodeTestCapture();

  // 3. Restore buggy state as default starting state for live demos
  restoreUnguardedRace();

  const recordedBundle = {
    generatedAt: new Date().toISOString(),
    scenario: 'Checkout -> Inventory -> Orders (Last-Item Race)',
    sku: 'KIRO-LANTERN-01',
    before: {
      ...beforeOutcome.dossier.beforeRun,
      firstInconsistency: beforeOutcome.dossier.firstInconsistency,
      probableCause:
        'Non-atomic read-then-write across async await paymentGateway.authorize() boundary (TOCTOU race).',
      sourceExcerpt: beforeOutcome.dossier.sourceExcerpt,
      testOutput: beforeTest.output
    },
    after: {
      ...afterOutcome.dossier.afterRun,
      firstInconsistency: null,
      probableCause: 'Serialized read-check-write using per-SKU mutex (withSkuLock).',
      sourceExcerpt: afterOutcome.dossier.sourceExcerpt,
      testOutput: afterTest.output
    }
  };

  mkdirSync(dirname(RECORDED_CASE_PATH), { recursive: true });
  writeFileSync(RECORDED_CASE_PATH, JSON.stringify(recordedBundle, null, 2), 'utf8');
  console.log('Recorded authentic BEFORE & AFTER runs to', RECORDED_CASE_PATH);
  console.log('BEFORE:', {
    accepted: beforeOutcome.acceptedCount,
    rejected: beforeOutcome.rejectedCount,
    finalStock: beforeOutcome.finalStock,
    testPassed: beforeTest.passed
  });
  console.log('AFTER:', {
    accepted: afterOutcome.acceptedCount,
    rejected: afterOutcome.rejectedCount,
    finalStock: afterOutcome.finalStock,
    testPassed: afterTest.passed
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
