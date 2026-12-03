import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProbe } from '@vivisect/probe';
import { runConcurrentCheckoutScenario, readInventorySourceExcerpt } from './runner.js';
import { applyAtomicLockPatch, restoreUnguardedRace } from './patchManager.js';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const API_DIR = resolve(__dirname, '..');
const ROOT_DIR = resolve(__dirname, '../../..');
const AUTOPSY_PATH = resolve(ROOT_DIR, '.vivisect/latest-autopsy.json');

const PORT = Number(process.env.VIVISECT_PORT ?? 7778);
const probe = createProbe({ autopsyPath: AUTOPSY_PATH });

async function executeRegressionTest() {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, ['--test', 'test/race.test.js'], {
      cwd: API_DIR,
      timeout: 15000
    });
    return { passed: true, output: `${stdout}\n${stderr}`.trim() };
  } catch (err) {
    return { passed: false, output: `${err.stdout ?? ''}\n${err.stderr ?? ''}`.trim() };
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        mode: 'LIVE',
        patched: readInventorySourceExcerpt().isPatched
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/api/autopsy') {
      sendJson(res, 200, {
        autopsy: probe.latestAutopsy,
        sourceExcerpt: readInventorySourceExcerpt()
      });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/trigger-race') {
      const outcome = await runConcurrentCheckoutScenario(probe);
      const testResult = await executeRegressionTest();
      sendJson(res, 200, {
        ...outcome,
        testOutput: testResult.output,
        regressionPassed: testResult.passed
      });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/exorcise') {
      applyAtomicLockPatch();
      const testResult = await executeRegressionTest();
      const outcome = await runConcurrentCheckoutScenario(probe, { runType: 'after' });
      sendJson(res, 200, {
        ...outcome,
        testOutput: testResult.output,
        regressionPassed: testResult.passed
      });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/reset-bug') {
      restoreUnguardedRace();
      probe.beforeRun = null;
      probe.afterRun = null;
      const excerpt = readInventorySourceExcerpt();
      probe.broadcast({ type: 'bug_reset', sourceExcerpt: excerpt });
      sendJson(res, 200, { reset: true, sourceExcerpt: excerpt });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/verification-event') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const payload = body ? JSON.parse(body) : {};
        probe.broadcast({ type: 'mcp_verification', ...payload });
        sendJson(res, 200, { broadcasted: true });
      });
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
});

probe.attachWebSocket(server);

server.listen(PORT, () => {
  console.log(`Vivisect haunted-api + WebSocket probe listening on http://localhost:${PORT}`);
});
