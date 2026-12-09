import { forwardRef } from 'react';
import type { DriveGear } from '@/game/Vehicle';

interface HudProps {
  speedKmh: number;
  gear: DriveGear;
  firstPerson: boolean;
  walking: boolean;
  nearVehicle: boolean;
  tripProgress: number;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onToggleSeat: () => void;
}

export const Hud = forwardRef<HTMLDivElement, HudProps>(function Hud(
  { speedKmh, gear, firstPerson, walking, nearVehicle, tripProgress, onShiftUp, onShiftDown, onToggleSeat },
  _ref
) {
  const needle = Math.min(speedKmh / 160, 1);
  const angle = -120 + needle * 240;
  const gearNames: Record<DriveGear, string> = {
    R: 'REVERSE', N: 'NEUTRAL', C: 'CLIMB', H: 'HANDLING', F: 'FAST',
  };
  const gearColor = gear === 'R' ? 'bg-amber-400 text-slate-900'
    : gear === 'F' ? 'bg-sky-400 text-slate-950'
    : gear === 'C' ? 'bg-emerald-400 text-slate-950'
    : 'bg-white/20 text-white';

  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-4 w-56 -translate-x-1/2 rounded-xl border border-white/20 bg-slate-950/80 px-4 py-2.5 text-white shadow-xl backdrop-blur">
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em] text-white/65">
          <span>Road trip</span>
          <span className="tabular-nums text-white">{Math.round(tripProgress * 100)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-300" style={{ width: (Math.round(tripProgress * 100) + '%') }} />
        </div>
        <div className="mt-1 text-center text-[9px] font-semibold tracking-wider text-white/45">NEXT CHECKPOINT {Math.min(3, Math.floor(tripProgress * 4) + 1)}</div>
      </div>

      <div className="pointer-events-none absolute left-4 top-4 flex select-none flex-col gap-2 rounded-xl border border-white/20 bg-slate-950/85 p-3 text-white shadow-xl backdrop-blur">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">Transmission</div>
        <div className="flex items-end gap-2">
          <span className="text-4xl font-black leading-none tabular-nums">{gear}</span>
          <span className="pb-1 text-sm font-bold tracking-wide">{gearNames[gear]}</span>
        </div>
        <div className="flex gap-1.5">
          {(['R', 'N', 'C', 'H', 'F'] as DriveGear[]).map((g) => (
            <div key={g} className={`flex h-7 w-8 items-center justify-center rounded-md text-xs font-extrabold ${g === gear ? gearColor : 'bg-white/10 text-white/55'}`}>
              {g}
            </div>
          ))}
        </div>
        {!walking && <div className="text-[10px] font-medium text-white/60">Q · shift up &nbsp; E · shift down</div>}
      </div>

      <div className="pointer-events-none absolute bottom-4 right-4 flex select-none flex-col items-center gap-2">
        <div className="relative h-32 w-32 rounded-full border-4 border-white/80 bg-slate-900/80 shadow-xl backdrop-blur">
          {Array.from({ length: 9 }, (_, i) => {
            const a = -120 + (i / 8) * 240;
            return <div key={i} className="absolute left-1/2 top-1/2 h-1.5 w-0.5 origin-top bg-white/70"
              style={{ transform: `rotate(${a}deg) translateY(-46px)`, height: i % 2 === 0 ? '10px' : '6px' }} />;
          })}
          <div className="absolute left-1/2 top-1/2 h-12 w-1 origin-bottom rounded-full bg-red-400 transition-transform duration-100"
            style={{ transform: `translateX(-50%) rotate(${angle}deg)`, transformOrigin: '50% 100%' }} />
          <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-center leading-none">
            <span className="text-xl font-bold tabular-nums text-white">{Math.round(speedKmh)}</span>
            <span className="block text-[9px] font-semibold tracking-widest text-white/60">KM/H</span>
          </div>
          <div className={`absolute -top-2 left-1/2 -translate-x-1/2 rounded px-2 py-1 text-[10px] font-bold ${gearColor}`}>
            {gear} · {gearNames[gear]}
          </div>
        </div>
        {!walking && <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={onShiftDown} className="rounded-lg border border-white/25 bg-slate-900/85 px-3 py-2 text-sm font-bold text-white shadow-lg hover:bg-slate-700">E · Down</button>
          <button onClick={onShiftUp} className="rounded-lg border border-white/25 bg-slate-900/85 px-3 py-2 text-sm font-bold text-white shadow-lg hover:bg-slate-700">Q · Up</button>
        </div>}
      </div>

      <div className="pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        <button onClick={onToggleSeat} className="rounded-full border border-white/30 bg-slate-900/85 px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur hover:bg-slate-700">
          {walking ? (nearVehicle ? 'F · Enter RV' : 'F · Return to RV (get closer)') : 'F · Exit RV'}
        </button>
        <div className="pointer-events-none rounded-full bg-slate-900/70 px-4 py-1.5 text-center text-xs font-medium text-white/90 shadow-lg backdrop-blur">
          {walking
            ? 'WASD move · Mouse look (click game) · Space jump · G sit / stand · F enter RV'
            : `W / ↑ throttle · S / ↓ brake · A / D steer · Q / E gears · C camera (${firstPerson ? 'first-person' : 'third-person'}) · checkpoints save progress`}
        </div>
      </div>
    </>
  );
});
