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
    R: 'REVERSE', P: 'PARK', N: 'NEUTRAL', D: 'DRIVE', C: 'CRUISE',
  };
  const gearColor = gear === 'R' ? 'bg-orange-300 text-slate-950'
     : gear === 'P' ? 'bg-slate-300 text-slate-950'
    : gear === 'C' ? 'bg-lime-300 text-slate-950'
    : gear === 'D' ? 'bg-cyan-300 text-slate-950'
    : 'bg-white text-slate-950';

  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-4 w-64 -translate-x-1/2 rounded-2xl border-2 border-white/80 bg-gradient-to-br from-sky-950/90 to-indigo-950/90 px-4 py-3 text-white shadow-[0_8px_0_rgba(15,23,42,0.35)] backdrop-blur-md">
        <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-cyan-100/75">
          <span>✦ THE BIG ROAD TRIP</span>
          <span className="rounded-full bg-lime-300 px-2 py-0.5 text-slate-950">{Math.round(tripProgress * 100)}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full border border-white/30 bg-slate-950/70 p-0.5">
          <div className="h-full rounded-full bg-gradient-to-r from-lime-300 via-emerald-300 to-cyan-300 transition-[width] duration-300" style={{ width: (Math.round(tripProgress * 100) + '%') }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[9px] font-bold tracking-widest text-white/55">
          <span>START</span><span>NEXT CHECKPOINT {Math.min(3, Math.floor(tripProgress * 4) + 1)}</span><span>DESTINATION</span>
        </div>
      </div>

      {!walking && <div className="pointer-events-none absolute left-4 top-4 flex select-none flex-col gap-2 rounded-2xl border-2 border-white/75 bg-gradient-to-br from-slate-950/90 to-blue-950/90 p-3 text-white shadow-[0_7px_0_rgba(15,23,42,0.35)] backdrop-blur-md">
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-200">RV DASHBOARD</div>
        <div className="flex items-end gap-2">
          <span className="text-4xl font-black leading-none tabular-nums">{gear}</span>
          <span className="pb-1 text-xs font-extrabold tracking-wide">{gearNames[gear]}</span>
        </div>
        <div className="flex gap-1.5">
          {(['R', 'P', 'N', 'D', 'C'] as DriveGear[]).map((g) => (
            <div key={g} className={`flex h-7 w-8 items-center justify-center rounded-lg border border-white/15 text-xs font-black ${g === gear ? gearColor + ' shadow-[0_0_12px_rgba(163,230,53,0.4)]' : 'bg-white/10 text-white/55'}`}>
              {g}
            </div>
          ))}
        </div>
        <div className="text-[10px] font-semibold text-white/65">Q / E · CHANGE GEAR</div>
      </div>}

      {!walking && <div className="pointer-events-none absolute bottom-5 right-5 flex select-none flex-col items-center gap-2">
        <div className="relative h-36 w-36 rounded-full border-[5px] border-white bg-gradient-to-br from-slate-800 to-slate-950 shadow-[0_8px_0_rgba(15,23,42,0.4)]">
          {Array.from({ length: 9 }, (_, i) => {
            const a = -120 + (i / 8) * 240;
            return <div key={i} className="absolute left-1/2 top-1/2 h-1.5 w-0.5 origin-top bg-white/80"
              style={{ transform: `rotate(${a}deg) translateY(-52px)`, height: i % 2 === 0 ? '11px' : '6px' }} />;
          })}
          <div className="absolute left-1/2 top-1/2 h-14 w-1.5 origin-bottom rounded-full bg-orange-300 shadow-[0_0_8px_rgba(253,186,116,0.8)] transition-transform duration-100"
            style={{ transform: `translateX(-50%) rotate(${angle}deg)`, transformOrigin: '50% 100%' }} />
          <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-900 bg-white" />
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-center leading-none">
            <span className="text-2xl font-black tabular-nums text-white">{Math.round(speedKmh)}</span>
            <span className="block text-[9px] font-black tracking-widest text-cyan-200">KM/H</span>
          </div>
          <div className={`absolute -top-2 left-1/2 -translate-x-1/2 rounded-lg border-2 border-white px-2 py-1 text-[10px] font-black shadow ${gearColor}`}>
            {gear} · {gearNames[gear]}
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={onShiftDown} className="rounded-xl border-2 border-white/80 bg-orange-300 px-3 py-2 text-xs font-black text-slate-950 shadow-[0_4px_0_rgba(124,45,18,0.55)] hover:-translate-y-0.5">E · DOWN</button>
          <button onClick={onShiftUp} className="rounded-xl border-2 border-white/80 bg-lime-300 px-3 py-2 text-xs font-black text-slate-950 shadow-[0_4px_0_rgba(63,98,18,0.55)] hover:-translate-y-0.5">Q · UP</button>
        </div>
      </div>}

      <div className="pointer-events-auto absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        <button onClick={onToggleSeat} className="rounded-full border-2 border-white bg-gradient-to-r from-lime-300 to-emerald-300 px-5 py-2.5 text-xs font-black text-slate-950 shadow-[0_5px_0_rgba(15,23,42,0.45)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5">
          {walking ? (nearVehicle ? '🚐  F · HOP IN RV' : 'F · GET CLOSER TO RV') : '🚶  F · GET OUT & EXPLORE'}
        </button>
        <div className="pointer-events-none rounded-2xl border border-white/30 bg-slate-950/75 px-4 py-2 text-center text-[11px] font-bold text-white shadow-lg backdrop-blur-md">
          {walking
            ? 'WASD MOVE  ·  MOUSE LOOK  ·  SHIFT SPRINT  ·  G OPEN DOOR / USE SEAT'
            : `W / ↑ ACCELERATE  ·  S / ↓ BRAKE  ·  A / D STEER  ·  C CAMERA (${firstPerson ? '1ST' : '3RD'})  ·  CHECKPOINTS SAVE`}
        </div>
      </div>
    </>
  );
});
