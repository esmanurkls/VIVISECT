import { Play, Radio, X } from 'lucide-react';

interface LaunchModalProps {
  open: boolean;
  liveAvailable: boolean;
  onStartRecorded: () => void;
  onConnectLive: () => void;
  onClose: () => void;
}

export function LaunchModal({
  open,
  liveAvailable,
  onStartRecorded,
  onConnectLive,
  onClose
}: LaunchModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/85 backdrop-blur-md p-4">
      <div className="relative max-w-3xl w-full rounded-xl bg-[#171819] border border-[#2E3134] shadow-[0_24px_80px_rgba(0,0,0,0.75)] p-6 md:p-8">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded bg-[#202224] border border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]"
          aria-label="Close launcher"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          <span className="font-display-tight text-3xl text-[#F2EFE9]">VIVISECT</span>
          <span className="px-2.5 py-0.5 rounded bg-[#202224] border border-[#2E3134] font-mono text-[10px] tracking-widest text-[#FF6B42]">
            KIROWEEN 2026 · FRANKENSTEIN
          </span>
        </div>

        <h1 className="font-display-tight text-4xl md:text-5xl text-[#F2EFE9] leading-[0.98]">
          TWO ORDERS. ONE ITEM.{' '}
          <span className="text-[#FF6B42]">BOTH SUCCEEDED.</span>
        </h1>

        <p className="mt-3 font-sans text-sm text-[#9BA09A] max-w-2xl leading-relaxed">
          Dissect a real Node.js checkout race condition in 3D, watch the Kiro-Lantern pumpkin’s fuel trail drain as{' '}
          <span className="font-mono text-[#F2EFE9]">InventoryService</span> crumbles to{' '}
          <span className="font-mono text-[#D64218]">stock: -1</span>, rewind to the exact divergence millisecond, and
          trigger Kiro MCP to patch and prove <span className="font-mono text-[#A3B18A]">stock: 0</span> with a
          passing regression test.
        </p>

        <div className="mt-6 grid md:grid-cols-2 gap-4">
          {/* Featured Recorded Case */}
          <div className="p-5 rounded-lg bg-[#202224] border border-[#FF6B42] flex flex-col justify-between">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-[#FF6B42]">
                RECORDED CASE · INSTANT REPLAY
              </div>
              <h3 className="mt-1.5 font-display-tight text-xl text-[#F2EFE9]">
                EXPLORE CAPTURED RACE NOW
              </h3>
              <p className="mt-2 font-sans text-xs text-[#9BA09A] leading-relaxed">
                Replay the authentic trace bundle captured from <span className="font-mono">haunted-api</span> right in
                your browser. Zero local setup required.
              </p>
            </div>
            <button
              onClick={onStartRecorded}
              className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded bg-[#FF6B42] hover:bg-[#ff7e59] text-[#171819] font-mono text-xs font-bold transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Investigation
            </button>
          </div>

          {/* Live Probe + Kiro MCP */}
          <div className="p-5 rounded-lg bg-[#202224] border border-[#8B956E]/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold tracking-widest text-[#A3B18A]">
                  LIVE PROBE + KIRO MCP
                </span>
                <span
                  className={`font-mono text-[10px] ${
                    liveAvailable ? 'text-[#A3B18A]' : 'text-[#9BA09A]'
                  }`}
                >
                  {liveAvailable ? '● ws://localhost:7778 ONLINE' : '○ local server offline'}
                </span>
              </div>
              <h3 className="mt-1.5 font-display-tight text-xl text-[#F2EFE9]">
                CONNECT LIVE RUNTIME
              </h3>
              <p className="mt-2 font-sans text-xs text-[#9BA09A] leading-relaxed">
                Run real HTTP requests against <span className="font-mono">examples/haunted-api</span> and patch{' '}
                <span className="font-mono">InventoryService.js</span> live via Kiro MCP &{' '}
                <span className="font-mono">node --test</span>.
              </p>
            </div>
            <button
              onClick={onConnectLive}
              className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded bg-[#8B956E] hover:bg-[#A3B18A] text-[#171819] font-mono text-xs font-bold transition-colors"
            >
              <Radio className="w-4 h-4" />
              {liveAvailable ? 'Launch Live Probe' : 'Preview City (Trailer Mode)'}
            </button>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#2E3134] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#9BA09A]">
          <span>1. Trigger Collision</span>
          <span>→</span>
          <span>2. Rewind to Divergence</span>
          <span>→</span>
          <span>3. Patch via Kiro MCP</span>
          <span>→</span>
          <span className="text-[#A3B18A]">4. Verify stock = 0 &amp; Heal</span>
        </div>
      </div>
    </div>
  );
}
