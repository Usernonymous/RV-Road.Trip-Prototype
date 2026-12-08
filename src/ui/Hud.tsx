import { forwardRef } from 'react';
import type { CabinControls } from '@/game/Input';

interface HudProps {
  speedKmh: number;
  gear: 'P' | 'D' | 'R';
  firstPerson: boolean;
}

export const Hud = forwardRef<HTMLDivElement, HudProps>(function Hud(
  { speedKmh, gear, firstPerson },
  _ref
) {
  const needle = Math.min(speedKmh / 160, 1);
  const angle = -120 + needle * 240;

  return (
    <>
      {/* Bottom-right per Boxity UI rules — top-left is reserved for the portal toolbar */}
      <div className="pointer-events-none absolute bottom-4 right-4 flex select-none flex-col items-center gap-2">
        <div className="relative h-32 w-32 rounded-full border-4 border-white/80 bg-slate-900/80 shadow-xl backdrop-blur">
          {Array.from({ length: 9 }, (_, i) => {
            const a = -120 + (i / 8) * 240;
            return (
              <div
                key={i}
                className="absolute left-1/2 top-1/2 h-1.5 w-0.5 origin-top bg-white/70"
                style={{
                  transform: `rotate(${a}deg) translateY(-46px)`,
                  height: i % 2 === 0 ? '10px' : '6px',
                }}
              />
            );
          })}
          <div
            className="absolute left-1/2 top-1/2 h-12 w-1 origin-bottom rounded-full bg-red-400 transition-transform duration-100"
            style={{ transform: `translateX(-50%) rotate(${angle}deg)`, transformOrigin: '50% 100%' }}
          />
          <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-center leading-none">
            <span className="text-xl font-bold tabular-nums text-white">
              {Math.round(speedKmh)}
            </span>
            <span className="block text-[9px] font-semibold tracking-widest text-white/60">
              KM/H
            </span>
          </div>
          <div
            className={`absolute -top-2 left-1/2 -translate-x-1/2 rounded px-1.5 py-0.5 text-[10px] font-bold ${
              gear === 'R' ? 'bg-amber-400 text-slate-900' : gear === 'D' ? 'bg-emerald-400 text-slate-900' : 'bg-white/20 text-white'
            }`}
          >
            {gear}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 select-none rounded-full bg-slate-900/70 px-4 py-1.5 text-center text-xs font-medium text-white/90 shadow-lg backdrop-blur">
        W / ↑ accelerate · S / ↓ brake &amp; reverse · A / D steer · C camera ({firstPerson ? 'first-person' : 'third-person'}) · R reset
      </div>
    </>
  );
});
