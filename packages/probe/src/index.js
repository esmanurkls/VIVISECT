import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { WebSocketServer } from 'ws';

/**
 * VivisectProbe propagates request identity across async boundaries via AsyncLocalStorage
 * and captures deterministic state snapshots via explicit probe.checkpoint() calls.
 */
export class VivisectProbe {
  constructor(options = {}) {
    this.maxFrames = options.maxFrames ?? 1000;
    this.autopsyPath = options.autopsyPath ?? null;
    this.traceStore = new AsyncLocalStorage();
    this.frames = [];
    this.runStartPerf = performance.now();
    this.currentRunId = null;
    this.wss = null;
    this.beforeRun = null;
    this.afterRun = null;
    this.latestAutopsy = this._loadExistingAutopsy();
  }

  _loadExistingAutopsy() {
    if (this.autopsyPath && existsSync(this.autopsyPath)) {
      try {
        return JSON.parse(readFileSync(this.autopsyPath, 'utf8'));
      } catch {
        return null;
      }
    }
    return null;
  }

  _persistAutopsy(dossier) {
    this.latestAutopsy = dossier;
    if (!this.autopsyPath) return;
    mkdirSync(dirname(this.autopsyPath), { recursive: true });
    writeFileSync(this.autopsyPath, JSON.stringify(dossier, null, 2), 'utf8');
  }

  startRun({ runId = `run_${Date.now()}`, scenario = 'checkout-race', runType = 'before' } = {}) {
    this.currentRunId = runId;
    this.frames = [];
    this.runStartPerf = performance.now();
    this.broadcast({
      type: 'run_started',
      runId,
      scenario,
      runType,
      startedAt: new Date().toISOString()
    });
    return runId;
  }

  withTrace({ traceId, reqLabel }, fn) {
    return this.traceStore.run({ traceId, reqLabel }, fn);
  }

  getContext() {
    return this.traceStore.getStore() ?? null;
  }

  checkpoint(service, stage, snapshot = {}, status = 'ok', meta = {}) {
    const ctx = this.traceStore.getStore();
    const tMs = Number(Math.max(0, performance.now() - this.runStartPerf).toFixed(2));
    const frame = {
      id: `frame_${this.frames.length + 1}`,
      seq: this.frames.length + 1,
      runId: this.currentRunId,
      tMs,
      traceId: ctx?.traceId ?? snapshot.traceId ?? 'system',
      reqLabel: ctx?.reqLabel ?? snapshot.reqLabel ?? 'system',
      service,
      stage,
      snapshot,
      status,
      file: meta.file ?? null,
      line: meta.line ?? snapshot.line ?? null
    };

    if (this.frames.length >= this.maxFrames) {
      this.frames.shift();
    }
    this.frames.push(frame);
    this.broadcast({ type: 'checkpoint', frame });
    return frame;
  }

  completeRun(summary) {
    const firstErrorFrame =
      this.frames.find((f) => f.status === 'error') ??
      this.frames.find((f) => typeof f.snapshot?.afterStock === 'number' && f.snapshot.afterStock < 0) ??
      null;

    const readFrames = this.frames.filter((f) => f.stage === 'readStock');
    const observedEvidence = summary.observedEvidence ?? [
      ...readFrames.map(
        (f) => `${f.reqLabel} read stock = ${f.snapshot.stock} at t=${f.tMs}ms (${f.service}:${f.line ?? '?'})`
      ),
      ...(firstErrorFrame
        ? [
            `${firstErrorFrame.reqLabel} wrote stock = ${firstErrorFrame.snapshot.afterStock} at t=${firstErrorFrame.tMs}ms`
          ]
        : [])
    ];

    const runRecord = {
      runId: this.currentRunId,
      runType: summary.runType ?? (summary.testPassed ? 'after' : 'before'),
      acceptedCount: summary.acceptedCount,
      rejectedCount: summary.rejectedCount,
      finalStock: summary.finalStock,
      testPassed: summary.testPassed,
      durationMs: summary.durationMs ?? Number((performance.now() - this.runStartPerf).toFixed(2)),
      frames: [...this.frames],
      observedEvidence
    };

    if (runRecord.runType === 'before') {
      this.beforeRun = runRecord;
    } else {
      this.afterRun = runRecord;
    }

    const dossier = {
      generatedAt: new Date().toISOString(),
      scenario: summary.scenario ?? 'Checkout -> Inventory -> Orders (Last-Item Race)',
      status: summary.testPassed ? 'HEALED' : 'FAILED',
      firstInconsistency: firstErrorFrame
        ? {
            service: firstErrorFrame.service,
            message: `${firstErrorFrame.service} -> stock: ${firstErrorFrame.snapshot.afterStock}`,
            observedAtMs: firstErrorFrame.tMs,
            frameId: firstErrorFrame.id,
            line: firstErrorFrame.line
          }
        : null,
      observedEvidence,
      probableCause: summary.probableCause ?? (
        summary.testPassed
          ? 'Resolved via atomic per-SKU reservation lock serializing read-check-write.'
          : 'Non-atomic read-then-write across async await paymentGateway.authorize() boundary (TOCTOU race).'
      ),
      sourceExcerpt: summary.sourceExcerpt ?? null,
      beforeRun: this.beforeRun,
      afterRun: this.afterRun,
      latestRun: runRecord
    };

    this._persistAutopsy(dossier);
    this.broadcast({ type: 'run_completed', summary: runRecord, autopsy: dossier });
    return dossier;
  }

  attachWebSocket(server) {
    this.wss = new WebSocketServer({ server });
    this.wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          type: 'init',
          mode: 'LIVE',
          autopsy: this.latestAutopsy,
          frames: this.frames
        })
      );
    });
    return this.wss;
  }

  broadcast(payload) {
    if (!this.wss) return;
    const raw = JSON.stringify(payload);
    for (const client of this.wss.clients) {
      if (client.readyState === 1) {
        client.send(raw);
      }
    }
  }
}

export function createProbe(options = {}) {
  return new VivisectProbe(options);
}
