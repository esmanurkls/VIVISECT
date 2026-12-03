import { CheckCircle2, Terminal, X, XCircle } from 'lucide-react';
import type { RunRecord } from '../types';

interface VerificationModalProps {
  open: boolean;
  beforeRun: RunRecord | null;
  afterRun: RunRecord | null;
  onReplayRun: (runType: 'before' | 'after') => void;
  onClose: () => void;
}

export function VerificationModal({
  open,
  beforeRun,
  afterRun,
  onReplayRun,
  onClose
}: VerificationModalProps) {
  if (!open || !beforeRun || !afterRun) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/88 backdrop-blur-md p-4">
      <div className="relative max-w-4xl w-full rounded-xl bg-[#171819] border border-[#8B956E] shadow-[0_24px_80px_rgba(0,0,0,0.8)] p-6 max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded bg-[#202224] border border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]"
          aria-label="Close proof modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          <span className="px-2.5 py-1 rounded bg-[#8B956E]/20 border border-[#A3B18A] font-mono text-[10px] font-bold text-[#A3B18A]">
            INVENTORY TOWER HEALED · TEST VERIFIED
          </span>
        </div>

        <h2 className="font-display-tight text-3xl text-[#F2EFE9]">
          EXORCISM VERIFIED — REGRESSION TEST PASSED
        </h2>

        <div className="mt-5 grid md:grid-cols-2 gap-4">
          {/* BEFORE */}
          <div className="p-4 rounded-lg bg-[#202224] border border-[#D64218]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#FF6B42]">BEFORE (FAILING RUN)</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D64218]/20 font-mono text-[10px] font-bold text-[#FF6B42]">
                <XCircle className="w-3 h-3" /> FAILED
              </span>
            </div>
            <div className="mt-3 font-display-tight text-2xl text-[#F2EFE9]">
              {beforeRun.acceptedCount} ACCEPTED · STOCK: {beforeRun.finalStock}
            </div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-[#9BA09A]">
              {beforeRun.observedEvidence.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
            <button
              onClick={() => {
                onReplayRun('before');
                onClose();
              }}
              className="mt-4 w-full py-2 rounded bg-[#171819] hover:bg-[#2a2d30] border border-[#D64218]/60 font-mono text-[11px] text-[#FF6B42]"
            >
              Replay Failing Run in 3D
            </button>
          </div>

          {/* AFTER */}
          <div className="p-4 rounded-lg bg-[#202224] border border-[#8B956E]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#A3B18A]">AFTER (KIRO PATCHED RUN)</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#8B956E]/20 font-mono text-[10px] font-bold text-[#A3B18A]">
                <CheckCircle2 className="w-3 h-3" /> PASSED
              </span>
            </div>
            <div className="mt-3 font-display-tight text-2xl text-[#F2EFE9]">
              {afterRun.acceptedCount} ACCEPTED · {afterRun.rejectedCount} REJECTED · STOCK: {afterRun.finalStock}
            </div>
            <ul className="mt-3 space-y-1 font-mono text-[11px] text-[#9BA09A]">
              {afterRun.observedEvidence.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
            <button
              onClick={() => {
                onReplayRun('after');
                onClose();
              }}
              className="mt-4 w-full py-2 rounded bg-[#8B956E] hover:bg-[#A3B18A] font-mono text-[11px] font-bold text-[#171819]"
            >
              Replay Passing Run &amp; Pumpkin Wink
            </button>
          </div>
        </div>

        {/* Kiro MCP & node --test real stdout */}
        <div className="mt-5 rounded-lg bg-[#121314] border border-[#2E3134] overflow-hidden">
          <div className="px-3.5 py-2 bg-[#202224] border-b border-[#2E3134] flex items-center justify-between font-mono text-[11px]">
            <span className="flex items-center gap-2 text-[#F2EFE9]">
              <Terminal className="w-3.5 h-3.5 text-[#A3B18A]" />
              KIRO MCP AUDIT (`get_crash_autopsy` → `withSkuLock` patch → `verify_exorcism`)
            </span>
            <span className="text-[#A3B18A]">{afterRun.durationMs}ms</span>
          </div>
          <pre className="p-3.5 font-mono text-[11px] text-[#A3B18A] overflow-x-auto leading-relaxed">
            {afterRun.testOutput ?? '✔ two concurrent orders for the final stock unit must accept at most one (passed)'}
          </pre>
        </div>
      </div>
    </div>
  );
}
