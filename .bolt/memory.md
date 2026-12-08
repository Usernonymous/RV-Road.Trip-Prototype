# Project memory

## Product intent & audience

- Game: **RV Roadtrip** — a 3D browser game for the Bloxity/Boxity gaming platform (not a standalone site or desktop app). Must be embeddable/hosted inside Boxity.
- Fully 3D open countryside, colorful cartoon graphics, RV driving, first- and third-person cameras. Multiplayer is planned for the future (not yet built).
- Milestone 1 (delivered): cartoon RV, winding road, countryside, driving physics (accel/brake/steer, handbrake, off-road slowdown), collisions, dual cameras, speedometer, keyboard controls. Playability prioritized over decorative menus.
- Avoid building features Boxity provides itself: no menus, pause screen, sign-in, chat, or leaderboards.

## Brand personality & voice

- Playful, lighthearted road-trip vibe; cartoon toy-like charm rather than realism.
- RV visual identity: white coach with orange trim, awning, roof lights, ladder, chrome details.

## Visual design & UX direction

- Low-poly cartoon style built from Three.js primitives; rolling green hills, trees, barns, farmhouses, fences, rocks, clouds, sun/sky.
- Road is a smooth ribbon from a Catmull-Rom spline with center dashes.
- HUD (React/Tailwind): speedometer with gauge needle + digital km/h, control hints.
- **HUD placement: bottom-right; top-left is reserved by the Boxity portal toolbar.**
- Controls: W/↑ accelerate, S/↓ brake/reverse, A/D steer, Space handbrake, R reset to road start, **C** toggles third-person chase cam ↔ first-person driver's seat.

## Decisions, constraints & rationale

- Stack: Vite + TypeScript + Three.js; React used only as a thin HUD shell (per `.bolt/prompt` stack guidance).
- Physics: custom lightweight arcade vehicle model (purpose-built, no cannon-es yet); a full physics library may be swapped in later if multiplayer requires it.
- SDK usage (`src/sdk/boxity.ts`): only documented Boxity functions — `init()`, `loadingEnd()` after first frame, `portal.showMenu(true)` on Escape, `respawn_request` handling. **No invented SDK functions or auth systems.** All SDK calls guarded so the game runs standalone in local preview without errors.
- Fixed-timestep update loop in `Game.ts` orchestrator.
- Module layout: `src/game/{Game,World,RV,Vehicle,CameraRig,Input}.ts`, `src/ui/Hud.tsx`, `src/sdk/boxity.ts`; `@/` alias for imports.
- Nothing to persist yet, so no Supabase/data layer.

## Open questions & assumptions

- Not visually play-tested in the build environment; awaiting user feedback on look/feel.
- Whether to adopt cannon-es (or another physics lib) for multiplayer-era collision/netcode.
- Multiplayer architecture (networking, state sync) undefined; may affect world/vehicle abstractions.
- Exact Boxity SDK capabilities beyond documented calls unverified — stay conservative.