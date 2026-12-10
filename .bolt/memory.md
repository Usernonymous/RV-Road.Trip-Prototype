# Project memory

## Product intent & audience

- Game: **RV Roadtrip** — a standalone PC game project, currently built with Vite + TypeScript + Three.js. It is no longer being developed for or published through Bloxity/Boxity.
- Fully 3D open countryside, RV driving, first- and third-person cameras, and exploration on foot. Multiplayer is a future goal, not yet implemented.
- Existing milestone: stylized RV, winding road, countryside, driving physics (acceleration, braking, steering, handbrake, off-road slowdown), collisions, dual cameras, speedometer, keyboard controls, and walking.
- Preserve the existing game and its systems when upgrading the world; do not replace the project with a new engine or a new codebase.

## Brand personality & voice

- Playful road-trip adventure with a beautiful, expansive countryside.
- RV visual identity: white coach with orange trim, awning, roof lights, ladder, chrome details, and a detailed interior.

## Visual design & UX direction

- Keep the Three.js world fully 3D. Aim for a rich, scenic, stylized environment with rolling terrain, forested hills, mountain passes, rivers, lakes, rocks, trees, barns, farmhouses, fences, and atmospheric distance.
- Roads should follow the actual terrain with substantial elevation changes: steep climbs, descents, blind bends, uneven sections, and cambered corners. Driving should be challenging but enjoyable.
- The road must not look like a flat ribbon laid over a flat map. Terrain height and road elevation should work together.
- HUD (React/Tailwind): speedometer, gear indicator, trip progress, and control hints.
- Controls: W/↑ accelerate, S/↓ brake, A/D steer, Space handbrake, Q/E change gear, F enter/exit RV, G interact with cabin, V toggle third-person chase cam ↔ first-person driver's seat. Escape releases pointer lock while exploring on foot.

## Decisions, constraints & rationale

- Stack: Vite + TypeScript + Three.js; React used as a thin HUD shell.
- Physics: custom lightweight arcade vehicle model. Improve handling gradually; preserve responsive, fun driving.
- Fixed-timestep update loop in `src/game/Game.ts`.
- Main modules: `src/game/{Game,World,Vehicle,RVModel,CameraRig,Input,Player}.ts`, `src/ui/Hud.tsx`.
- No Boxity SDK, portal integration, portal menu, or Boxity publishing requirements in the standalone project.
- Multiplayer architecture is not defined yet; avoid adding networking until the single-player world and driving feel are solid.

## Current world-upgrade work

- Strengthened the procedural terrain with larger mountain-pass ridges, deeper valleys, more varied cross-hills, and fine ground undulation.
- Increased terrain mesh resolution and slope-aware ground coloring for more detailed landforms.
- Added a winding turquoise mountain stream with riverbank boulders.
- Increased road bend variety and banking while keeping the road centerline aligned with the terrain.
- Added gravel shoulders along both sides of the road.
- Added instanced pine forests and roadside shrubs to increase forest density efficiently.
- Removed the Boxity SDK script and lifecycle integration from the active standalone app.
- Next priorities: improve road surface detail and the feeling of uneven suspension/traction, then visually play-test and tune performance.
