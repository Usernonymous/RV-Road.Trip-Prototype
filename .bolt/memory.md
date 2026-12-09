# Project memory

## Product intent & audience

- Game: **RV Roadtrip** — a 3D browser game for the Bloxity/Boxity gaming platform (not a standalone site or desktop app). Must be embeddable/hosted inside Boxity.
- Fully 3D open countryside, colorful cartoon graphics, RV driving, first- and third-person cameras. Multiplayer is planned for the future (not yet built).
- Current feature set (merged to main): driving with selectable gears, on-foot walking mode, checkpoint gates that save progress, rolling countryside terrain.
- Avoid building features Boxity provides itself: no menus, pause screen, sign-in, chat, or leaderboards.

## Brand personality & voice

- Playful, lighthearted road-trip vibe; cartoon toy-like charm rather than realism.
- RV visual identity: white coach with orange trim, awning, roof lights, ladder, chrome details.

## Visual design & UX direction

- Low-poly cartoon style built from Three.js primitives; rolling green hills, trees, barns, farmhouses, fences, rocks, clouds, sun/sky.
- Road is a smooth ribbon from a Catmull-Rom spline with center dashes.
- HUD (React/Tailwind): speedometer with gauge needle + digital km/h, control hints.
- **HUD placement: bottom-right; top-left is reserved by the Boxity portal toolbar.**
- C toggles third-person chase cam ↔ first-person driver's seat; walking mode is a separate camera/character mode.

## Decisions, constraints & rationale

- Stack: Vite + TypeScript + Three.js; React used only as a thin HUD shell (per `.bolt/prompt` stack guidance).
- Physics: custom lightweight arcade vehicle model; a full physics library may be swapped in later if multiplayer requires it.
- SDK usage (`src/sdk/boxity.ts`): only documented Boxity functions — `init()`, `loadingEnd()`, `portal.showMenu(true)`, `respawn_request`. **No invented SDK functions or auth systems.** All SDK calls guarded so the game runs standalone in local preview.
- Fixed-timestep update loop in `Game.ts` orchestrator.
- Module layout: `src/game/{Game,World,RV,Vehicle,CameraRig,Input}.ts`, `src/ui/Hud.tsx`, `src/sdk/boxity.ts`; `@/` alias for imports.
- **Project structure**: web code lives in `client/`; root `package.json` forwards npm commands into it. Client dependencies are installed — dev-server error resolved.
- **GitHub integration**: repo `Usernonymous/RV-Road.Trip-Prototype`. GitHub token is **read-only** (403 on branch creation/push attempts); user must set "Contents: Read and write" on the token for Bolt to push.
- **Git workflow (standing rule)**: all new work goes to the `bolt-development` branch (created locally, based on latest main, with one layout-tidy commit); **never commit to main**. Push to Boxity via `git push boxity HEAD:dev`. Boxity dev build is green at commit `89fb90a`.
- Nothing to persist yet beyond checkpoint progress, so no Supabase/data layer.

## Open questions & assumptions

- Pending user action: upgrade GitHub token to write access so Bolt can create `bolt-development` on GitHub and push there.
- Whether to adopt cannon-es (or another physics lib) for multiplayer-era collision/netcode.
- Multiplayer architecture (networking, state sync) undefined; may affect world/vehicle abstractions.
- Exact Boxity SDK capabilities beyond documented calls unverified — stay conservative.
- Checkpoint progress saving exists in-game; persistence mechanism/scope beyond session not yet clarified.