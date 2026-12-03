import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createProbe } from '@vivisect/probe';
import { runConcurrentCheckoutScenario, readInventorySourceExcerpt } from '../../../examples/haunted-api/src/runner.js';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(process.env.VIVISECT_ROOT ?? resolve(__dirname, '../../..'));
const API_DIR = resolve(ROOT_DIR, 'examples/haunted-api');
const AUTOPSY_PATH = resolve(ROOT_DIR, '.vivisect/latest-autopsy.json');
const LIVE_SERVER_URL = process.env.VIVISECT_API_URL ?? 'http://localhost:7778';

const server = new Server(
  { name: 'vivisect-mcp', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'get_crash_autopsy',
      description:
        'Returns the latest Vivisect crash autopsy dossier including first observed inconsistency, observed evidence vs probable cause, side-by-side race frames, and InventoryService source lines.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      }
    },
    {
      name: 'verify_exorcism',
      description:
        'Executes the real concurrency regression test (node --test test/race.test.js) against InventoryService.js, updates the autopsy dossier, and broadcasts verification results to any running Vivisect 3D UI.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      }
    }
  ]
}));

async function notifyLiveServer(payload) {
  try {
    await fetch(`${LIVE_SERVER_URL}/api/verification-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {
    // Live HTTP server may not be running during headless MCP invocation
  }
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name } = request.params;

  if (name === 'get_crash_autopsy') {
    let dossier = null;
    if (existsSync(AUTOPSY_PATH)) {
      dossier = JSON.parse(readFileSync(AUTOPSY_PATH, 'utf8'));
    } else {
      const probe = createProbe({ autopsyPath: AUTOPSY_PATH });
      const outcome = await runConcurrentCheckoutScenario(probe);
      dossier = outcome.dossier;
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              ...dossier,
              liveSourceExcerpt: readInventorySourceExcerpt()
            },
            null,
            2
          )
        }
      ]
    };
  }

  if (name === 'verify_exorcism') {
    let testPassed = false;
    let testOutput = '';
    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, ['--test', 'test/race.test.js'], {
        cwd: API_DIR,
        timeout: 15000
      });
      testPassed = true;
      testOutput = `${stdout}\n${stderr}`.trim();
    } catch (err) {
      testPassed = false;
      testOutput = `${err.stdout ?? ''}\n${err.stderr ?? ''}`.trim();
    }

    const probe = createProbe({ autopsyPath: AUTOPSY_PATH });
    const outcome = await runConcurrentCheckoutScenario(probe, {
      runType: testPassed ? 'after' : 'before'
    });

    const resultPayload = {
      testPassed,
      acceptedCount: outcome.acceptedCount,
      rejectedCount: outcome.rejectedCount,
      finalStock: outcome.finalStock,
      testOutput,
      dossier: outcome.dossier
    };

    await notifyLiveServer(resultPayload);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(resultPayload, null, 2)
        }
      ]
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
