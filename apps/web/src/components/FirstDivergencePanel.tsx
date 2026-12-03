import { AlertTriangle, CheckCircle2, FileCode2, ShieldAlert, Wrench } from 'lucide-react';
import type { CheckpointFrame, RunRecord, ScenePhase } from '../types';

interface FirstDivergencePanelProps {
  phase: ScenePhase;
  activeRun: RunRecord | null;
  beforeRun: RunRecord | null;
  afterRun: RunRecord | null;
  currentTimeMs: number;
  onExorcise: () => void;
  exorcising: boolean;
  onOpenVerificationModal: () => void;
}

export function FirstDivergencePanel({
  phase,
  activeRun,
  beforeRun,
  afterRun,
  currentTimeMs,
  onExorcise,
  exorcising,
  onOpenVerificationModal
}: FirstDivergencePanelProps) {
  const isHealed = phase === 'HEALED' || Boolean(activeRun?.testPassed);
  const frames = activeRun?.frames ?? [];
  const visibleFrames = frames.filter((f) => f.tMs <= currentTimeMs + 0.5);

  const reqAFrames = visibleFrames.filter((f) => f.reqLabel === 'req_A');
  const reqBFrames = visibleFrames.filter((f) => f.reqLabel === 'req_B');

  const sourceLines = activeRun?.sourceExcerpt?.lines ?? [];
  const isPatched = Boolean(activeRun?.sourceExcerpt?.isPatched);

  const renderLaneSteps = (laneFrames: CheckpointFrame[], label: string) => {
    const readF = laneFrames.find((f) => f.stage === 'readStock');
    const awaitF = laneFrames.find((f) => f.stage === 'awaitPayment');
    const writeF = laneFrames.find((f) => f.stage === 'writeStock');
    const rejectF = laneFrames.find((f) => f.stage === 'rejected');
    const lockF = laneFrames.find((f) => f.stage === 'acquireLock');

    const activeTime = writeF?.tMs ?? rejectF?.tMs ?? readF?.tMs;

    return (
      <div className="p-2.5 rounded bg-[#171819] border border-[#2E3134]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[11px] font-bold text-[#F2EFE9]">{label}</span>
          <span className="font-mono text-[10px] text-[#9BA09A]">
            {activeTime !== undefined ? `t=${activeTime.toFixed(1)}ms` : 'waiting'}
          </span>
        </div>
        <div className="space-y-1 font-mono text-[10px]">
          {lockF && (
            <div className="text-[#A3B18A]">0. lock = ACQUIRED</div>
          )}
          <div className={readF ? 'text-[#F2EFE9]' : 'text-[#4B5056]'}>
            1. read stock = {readF ? String(readF.snapshot.stock) : '—'}
          </div>
          <div className={awaitF ? 'text-[#FF6B42]' : 'text-[#4B5056]'}>
            2. {rejectF ? 'rejected (409)' : awaitF ? 'await authorize()' : 'await authorize()'}
          </div>
          <div
            className={
              writeF
                ? Number(writeF.snapshot.afterStock) < 0
                  ? 'text-[#D64218] font-bold'
                  : 'text-[#A3B18A] font-semibold'
                : rejectF
                  ? 'text-[#A3B18A]'
                  : 'text-[#4B5056]'
            }
          >
            3.{' '}
            {writeF
              ? `write stock = ${writeF.snapshot.afterStock}`
              : rejectF
                ? 'stock unchanged (0)'
                : 'pending write'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside className="w-full lg:w-[420px] shrink-0 bg-[#171819] border-l border-[#2E3134] flex flex-col h-full overflow-y-auto">
      <div className="p-4 space-y-3 flex-1">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="font-display-tight text-xl text-[#F2EFE9]">FIRST DIVERGENCE</h2>
          <span
            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
              isHealed
                ? 'bg-[#8B956E]/20 border-[#A3B18A] text-[#A3B18A]'
                : phase === 'PREVIEW_HEALTHY'
                  ? 'bg-[#202224] border-[#2E3134] text-[#9BA09A]'
                  : 'bg-[#D64218]/20 border-[#D64218] text-[#FF6B42]'
            }`}
          >
            {isHealed ? 'PASSED' : phase === 'PREVIEW_HEALTHY' ? 'STANDBY' : 'FAILED'}
          </span>
        </div>

        {/* First Observed Inconsistency Alert */}
        <div
          className={`p-3 rounded-md border flex items-start gap-2.5 ${
            isHealed
              ? 'bg-[#8B956E]/10 border-[#8B956E]'
              : phase === 'PREVIEW_HEALTHY'
                ? 'bg-[#202224] border-[#2E3134]'
                : 'bg-[#D64218]/12 border-[#D64218]'
          }`}
        >
          {isHealed ? (
            <CheckCircle2 className="w-4 h-4 text-[#A3B18A] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                phase === 'PREVIEW_HEALTHY' ? 'text-[#9BA09A]' : 'text-[#FF6B42]'
              }`}
            />
          )}
          <div className="font-mono text-xs leading-relaxed">
            {isHealed ? (
              <span className="text-[#A3B18A]">
                Verified Safe: InventoryService → 1 accepted, 1 rejected, stock: 0
              </span>
            ) : phase === 'PREVIEW_HEALTHY' ? (
              <span className="text-[#9BA09A]">
                All 3 services nominal. Click <strong className="text-[#F2EFE9]">Start Investigation</strong> to run
                concurrent checkout requests.
              </span>
            ) : (
              <span className="text-[#F2EFE9]">
                First observed inconsistency:{' '}
                <strong className="text-[#FF6B42]">InventoryService → stock: -1</strong>
              </span>
            )}
          </div>
        </div>

        {/* Observed Evidence (Strictly separated from Probable Cause) */}
        <div className="p-3 rounded-md bg-[#202224] border border-[#2E3134]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#9BA09A]">
              OBSERVED EVIDENCE
            </span>
            <span className="font-mono text-[10px] text-[#9BA09A]">
              {activeRun?.runId ? activeRun.runId.slice(0, 12) : 'TRACE #8841'}
            </span>
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[#F2EFE9]">
            {(activeRun?.observedEvidence ?? ['Awaiting checkpoint capture...']).slice(0, 4).map((ev, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className={isHealed ? 'text-[#A3B18A]' : 'text-[#FF6B42]'}>•</span>
                <span className="break-words">{ev}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Probable Cause */}
        <div className="p-3 rounded-md bg-[#202224] border border-[#2E3134]">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#9BA09A]">
              PROBABLE CAUSE
            </span>
            <span
              className={`font-mono text-[10px] font-semibold ${
                isHealed ? 'text-[#A3B18A]' : 'text-[#FF6B42]'
              }`}
            >
              {isHealed ? 'ATOMIC MUTEX' : 'TOCTOU RACE'}
            </span>
          </div>
          <p className="font-sans text-xs text-[#F2EFE9]/90 leading-relaxed">
            {activeRun?.probableCause ??
              'Non-atomic read-then-write across async await paymentGateway.authorize() boundary.'}
          </p>
        </div>

        {/* Side-by-Side Race Collision */}
        <div className="p-3 rounded-md bg-[#202224] border border-[#2E3134]">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#9BA09A]">
              SIDE-BY-SIDE RACE COLLISION
            </span>
            <span className="font-mono text-[10px] text-[#FF6B42]">Δ 2.0ms overlap</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {renderLaneSteps(reqAFrames, 'req_A')}
            {renderLaneSteps(reqBFrames, 'req_B')}
          </div>
        </div>

        {/* Source Code Snippet */}
        <div className="rounded-md bg-[#121314] border border-[#2E3134] overflow-hidden">
          <div className="px-3 py-1.5 bg-[#202224] border-b border-[#2E3134] flex items-center justify-between font-mono text-[10px]">
            <span className="flex items-center gap-1.5 text-[#F2EFE9]">
              <FileCode2 className="w-3.5 h-3.5 text-[#9BA09A]" />
              InventoryService.js
            </span>
            <span className={isPatched ? 'text-[#A3B18A]' : 'text-[#FF6B42]'}>
              {isPatched ? 'LOCKED · SAFE' : 'UNGUARDED'}
            </span>
          </div>
          <div className="p-2.5 font-mono text-[10px] leading-5 overflow-x-auto max-h-40 overflow-y-auto">
            {sourceLines.length === 0 ? (
              <div className="text-[#9BA09A]">// Load a trace to inspect InventoryService.js</div>
            ) : (
              sourceLines
                .filter((l) => !l.text.includes('VIVISECT_PATCH_'))
                .slice(0, 14)
                .map((l) => {
                  const isBugLine =
                    !isPatched &&
                    (l.text.includes('getStock') ||
                      l.text.includes('authorize') ||
                      l.text.includes('setStock'));
                  const isFixLine =
                    isPatched && (l.text.includes('withSkuLock') || l.text.includes('acquireLock'));

                  return (
                    <div
                      key={l.line}
                      className={`px-1.5 rounded flex gap-2 whitespace-pre ${
                        isBugLine
                          ? 'bg-[#D64218]/20 text-[#F2EFE9]'
                          : isFixLine
                            ? 'bg-[#8B956E]/20 text-[#A3B18A]'
                            : 'text-[#9BA09A]'
                      }`}
                    >
                      <span className="w-5 text-right text-[#4B5056] select-none">{l.line}</span>
                      <span>{l.text}</span>
                    </div>
                  );
                })
            )}
          </div>
        </div>

        {/* Before vs After Summary Card when available */}
        {beforeRun && afterRun && (
          <button
            onClick={onOpenVerificationModal}
            className="w-full p-2.5 rounded-md bg-[#8B956E]/12 hover:bg-[#8B956E]/20 border border-[#8B956E] text-left transition-colors"
          >
            <div className="flex items-center justify-between font-mono text-[10px] text-[#A3B18A] font-bold">
              <span>BEFORE vs AFTER TEST PROOF</span>
              <span>OPEN AUDIT →</span>
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#F2EFE9]">
              Before: {beforeRun.acceptedCount} accepted · stock {beforeRun.finalStock} → After:{' '}
              {afterRun.acceptedCount} accepted, {afterRun.rejectedCount} rejected · stock {afterRun.finalStock}
            </div>
          </button>
        )}
      </div>

      {/* Bottom Sticky Exorcism CTA */}
      <div className="p-4 pt-2 border-t border-[#2E3134] bg-[#171819]">
        {isHealed ? (
          <button
            onClick={onOpenVerificationModal}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#8B956E] hover:bg-[#A3B18A] text-[#171819] font-mono text-xs font-bold transition-colors"
          >
            <ShieldAlert className="w-4 h-4" />
            View Before/After & Kiro MCP Proof
          </button>
        ) : (
          <button
            onClick={onExorcise}
            disabled={exorcising}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#8B956E] hover:bg-[#A3B18A] text-[#171819] font-mono text-xs font-bold transition-colors disabled:opacity-60 shadow-[0_0_24px_rgba(139,149,110,0.22)]"
          >
            <Wrench className="w-4 h-4" />
            {exorcising ? 'Running Kiro MCP Exorcism...' : 'Exorcise with Kiro MCP & Verify Test'}
          </button>
        )}
      </div>
    </aside>
  );
}
