import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../settings';

interface Spider {
  id: number;
  x: number;
  y: number;
  drop: number;
  dur: number;
  size: number;
  web: boolean;
}

const MAX_ALIVE = 3;

function SpiderSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ filter: 'drop-shadow(0 0 4px var(--vv-accent, #FF6B42))' }}>
      <g stroke="#c9c2b4" strokeWidth="1.5" strokeLinecap="round" fill="none">
        <path d="M17 18 Q9 10 4 13" />
        <path d="M17 20 Q8 17 3 21" />
        <path d="M17 22 Q9 24 5 30" />
        <path d="M18 23 Q12 30 10 36" />
        <path d="M23 18 Q31 10 36 13" />
        <path d="M23 20 Q32 17 37 21" />
        <path d="M23 22 Q31 24 35 30" />
        <path d="M22 23 Q28 30 30 36" />
      </g>
      <ellipse cx="20" cy="24" rx="5.5" ry="6.5" fill="#1d1c20" stroke="#c9c2b4" strokeWidth="0.9" />
      <circle cx="20" cy="16.5" r="3.6" fill="#1d1c20" stroke="#c9c2b4" strokeWidth="0.9" />
      <circle cx="18.6" cy="15.8" r="1.1" fill="var(--vv-accent, #FF6B42)" />
      <circle cx="21.4" cy="15.8" r="1.1" fill="var(--vv-accent, #FF6B42)" />
    </svg>
  );
}

function WebSvg() {
  return (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden className="opacity-60">
      <g stroke="#d9d4c7" strokeWidth="0.6" fill="none" opacity="0.7">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
          <line key={a} x1="27" y1="27" x2={27 + 26 * Math.cos((a * Math.PI) / 180)} y2={27 + 26 * Math.sin((a * Math.PI) / 180)} />
        ))}
        {[6, 12, 18, 24].map((r) => (
          <polygon
            key={r}
            points={[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
              .map((a) => `${27 + r * Math.cos((a * Math.PI) / 180)},${27 + r * Math.sin((a * Math.PI) / 180)}`)
              .join(' ')}
          />
        ))}
      </g>
    </svg>
  );
}

/** A few spiders drop on silk threads beside the cursor while it moves over a [data-spiders] zone. */
export function SpiderCursor() {
  const { spiders, reducedMotion } = useSettings();
  const [items, setItems] = useState<Spider[]>([]);
  const last = useRef({ x: 0, y: 0, t: 0 });
  const nextId = useRef(1);
  const alive = useRef(0);

  useEffect(() => {
    if (!spiders || reducedMotion) {
      setItems([]);
      alive.current = 0;
      return;
    }
    const onMove = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-spiders]')) return;
      const now = performance.now();
      const dist = Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y);
      if (now - last.current.t < 420 || dist < 120 || alive.current >= MAX_ALIVE) return;
      last.current = { x: e.clientX, y: e.clientY, t: now };
      const side = Math.random() > 0.5 ? 1 : -1;
      const s: Spider = {
        id: nextId.current++,
        x: e.clientX + side * (22 + Math.random() * 26),
        y: e.clientY - 18 - Math.random() * 20,
        drop: 38 + Math.random() * 46,
        dur: 1500 + Math.random() * 700,
        size: 22 + Math.random() * 10,
        web: Math.random() > 0.55
      };
      alive.current++;
      setItems((prev) => [...prev, s]);
      window.setTimeout(() => {
        alive.current--;
        setItems((prev) => prev.filter((p) => p.id !== s.id));
      }, s.dur + 50);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [spiders, reducedMotion]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      {items.map((s) => (
        <div
          key={s.id}
          className="vv-spider absolute"
          style={{ left: s.x, top: s.y, ['--drop' as string]: `${s.drop}px`, animationDuration: `${s.dur}ms` }}
        >
          {s.web && (
            <div className="absolute -left-[27px] -top-[27px]">
              <WebSvg />
            </div>
          )}
          <div className="vv-thread absolute left-0 top-0 w-px bg-gradient-to-b from-transparent via-[#d9d4c7]/70 to-[#d9d4c7]" style={{ animationDuration: `${s.dur}ms` }} />
          <div className="vv-body absolute" style={{ left: -s.size / 2, animationDuration: `${s.dur}ms` }}>
            <SpiderSvg size={s.size} />
          </div>
        </div>
      ))}
    </div>
  );
}
