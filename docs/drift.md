# Fast & Furious Mode

The robotic car case study offers an engineering simulator, the physical prototype video and an optional arcade game at `/projects/robotic-car/#fast-furious`. Arcade speeds and handling are fictional. The game uses no remote vehicle controls, new network service or account.

## Playing

Choose **Play** to start the latest unlocked challenge, **Levels** to replay a challenge, or **Free Drift** to practice on any course. Follow the mint gates in order. A ring on the map marks the next one. Finish a lap and meet the course goals to unlock the next challenge. You can keep driving to finish an outstanding goal while time remains.

| Circuit | Challenge |
| --- | --- |
| Drift Academy | Follow the figure eight and hold a slide for 0.45 seconds. |
| Warehouse Run | Break three boxes and link two slides in 90 seconds. |
| Sideways Precision | Link two slides and bank 650 drift points. |
| Arm & Drift | Sweep three bullseyes with the arm and earn 250 drift points. Lower the claw near low beams. |
| Precision Pickup | Stow two cubes and score 200 drift points with at most six impacts. |
| Midnight Circuit | Hit two bullseyes, stow one cube and earn 800 drift points in 135 seconds. Watch for moving barriers. |

Steer into a turn at speed, tap the handbrake, hold the turn and use a little opposite steering to recover. Link slides within four seconds. Sustained speed and slip build a multiplier up to 5×. Impacts, excessive slip, reversing and leaving the course interrupt it. The drift allowance resets at the next gate. Hits, cargo and checkpoint bonuses contribute to the overall score separately.

| Action | Keyboard and mouse | Standard controller |
| --- | --- | --- |
| Drive, brake, hold to reverse | W, S or vertical arrows | Right and left triggers |
| Steer, handbrake | A, D or horizontal arrows, Space | Left stick, A |
| Aim arm | Mouse over road or I, J, K, L | Right stick |
| Assist with nearby targets | Hold Q | Hold LB |
| Grab, release, stow | Left click or Z, right click or X, E | X, B, Y |
| View, recover, pause | C, R, P or Escape | RB, Back, Start |
| Fullscreen | F or corner button | Corner button |

On touchscreens, hold Go, steer with a second finger and drag the road to aim. Hold Aim to track a nearby object. Slow down for pickups. Close on a blue cube and select Stow to transfer it to the tray. The overhead view helps with alignment.

Bronze requires a successful run. Silver requires at most four impacts and a time within 145% of par. Gold requires at most one impact, a 1.55× combo and a time at or below par. Recovery returns to the last gate and costs two seconds in a timed or untimed challenge. Free Drift has no clock limit, impact limit or required gates.

## Implementation

- `DriftGame.astro` renders the cover and defers the game module to the first interaction. Choosing a course loads the renderer and effects. The existing engineering simulator can load Three.js independently. Both use the geometry and joint transforms in `rover-model.ts`.
- `src/lib/drift/drive.ts` models front and rear slip, traction, weight transfer and yaw at 120 Hz. The accumulator limits catch-up to 0.2 seconds per frame. Very slow frames therefore slow simulated time.
- `tracks.ts` defines closed curves resampled by arc length. `race.ts` handles ordered crossings, scoring, recovery, contacts and goals. `arm.ts` handles reach, claw state and the tray transfer. Collisions use simplified shapes.
- `scenery.ts` groups static geometry into spatial cells. `paint.ts` creates local texture maps. `effects.ts` reuses prop meshes and bounded buffers for tyre marks, smoke and debris. `camera.ts` and `render.ts` handle the three views, resizing, quality changes and GPU disposal.
- `game.ts` owns one active run. Pausing stops rendering, physics and audio. Leaving through Astro cancels the run and releases the renderer and sound graph. WebGL 2 is required. A lost context can be retried on Low while retaining the simulation.
- `progress.ts` validates settings, medals and personal bests stored under `oa:drift:v1` in local storage. Private windows and blocked storage can limit persistence. Progress belongs to the current origin, so a preview and the production domain keep separate records.

## Reproducing the checks

Run `npm test` for the deterministic driving tests. A controller follows each course through ordinary pedal, steering and arm inputs. The tests also compare runs at 15, 30, 60, 90 and 144 Hz.

After `npm run build`, run `npm run qa:drift` to exercise the built page in Chromium, including fullscreen, multi-touch emulation, audio state, simulated gamepad input, graphics changes, context loss, menu persistence and navigation. It writes captures and a 50-frame browser timing sample under `qa-artifacts/drift`. The bundled QA launch flags use SwiftShader. These results measure software rendering and do not establish physical phone or integrated GPU performance.

Use `node scripts/exhibits-qa.mjs car fallback video` to test the engineering simulator and video. Run `npm run qa:network` to check lazy loading.
