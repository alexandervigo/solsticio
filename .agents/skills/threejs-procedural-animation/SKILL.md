---
name: threejs-procedural-animation
description: >-
  Use this skill when building or improving procedural 3D character rigs,
  articulated joints, locomotion, dodge/roll animations, or attack animations
  in Three.js (`src/game/models3d.ts`, `src/game/renderer3d.ts`, `src/game/engine.ts`).
---

# Three.js Procedural Character Animation Guide

Follow these rules to achieve expressive, weighty, 60 FPS procedural animations in Solsticio without skeletal asset bloat.

## 1. Hierarchical Rig Structure (`Rig3D`)

Prefer layered pivots over flat limbs attached to `body`:
- `root` → world position & facing yaw.
- `body` (hips / root motion) → vertical bounce, forward lean, roll pitch/spin, squash & stretch.
- `torso` (spine / chest) → counter-twist during walk, breathing pitch in idle, wind-up yaw during attacks.
- `head` → subtle counter-stabilization (keeps gaze forward while torso twists), reaction tilt on dodge/attack.
- `leftLeg` / `rightLeg` + optional `leftShin` / `rightShin` → knee bend on lift phase prevents stiff "scissor walking".
- `leftArm` / `rightArm` + optional `leftForearm` / `rightForearm` → natural elbow bend while carrying scythe, staff, flask, or dagger.
- `weaponPivot` → separate grip pivot so weapons can whip, trail, or snap at impact independently of the shoulder.
- Secondary pivots: `cape`, `hair`, `spinner`, `halo`, `ornament`.

## 2. Three-Phase Action Curves (Never Flat Sines)

For attacks (`attackProgress`: `1 -> 0`, so `t = 1 - attackProgress` in `[0, 1]`) and dodges (`dodgeProgress`: `1 -> 0`):

1. **Anticipation (`0.00 -> 0.24`):** Ease-out wind-up in the opposite direction (torso coils back, weapon draws back, body dips slightly).
2. **Active / Impact (`0.24 -> 0.56`):** Fast ease-in-out snap through the strike arc or roll peak. Weapon whips forward; torso drives the motion first, arm follows.
3. **Follow-through & Recovery (`0.56 -> 1.00`):** Smooth ease-out settle with slight overshoot on cape/weapon so weight reads clearly.

## 3. Differentiated Movement, Roll, and Attack by Character

Every animation state must reflect each hero's physical identity:

- **Vaelen (Heavy Knight):**
  - *Idle:* Deep slow chest breathing, scythe grounded/poised diagonally.
  - *Run:* Heavy forward torso lean, pronounced shoulder counter-swing, high knee drive, cape trailing low and wide.
  - *Roll (`dodge`):** Full armored forward shoulder-roll / tuck-and-drive (`body.rotation.x` full 360° tucked pitch with protective shoulder yaw and landing recovery).
  - *Attack:* Coiled two-beat scythe sweep—torso winds right, explodes left across a wide horizontal-diagonal arc, heavy follow-through.

- **Lyra (Arcane Weaver):**
  - *Idle:* Gentle hover/sway, astrolabe spinning, cloak billowing subtly.
  - *Run:* Weightless arcane glide (slight elevation, minimal vertical stomp, trailing legs, forward pitch, astrolabe leading).
  - *Roll (`dodge`):** Ethereal arcane blink-pirouette (elevated spiral spin along Y with tucked lean, flowing cape flare, accelerated astrolabe rings).
  - *Attack:* Staff-channel cast—torso rises and leans slightly back, right arm lifts & thrusts the astrolabe forward while left hand weaves counter-balance; astrolabe surges in speed.

- **Kael (Crimson Hunter):**
  - *Idle:* Low, coiled predator stance; slight alert head scanning; dagger poised, flask held ready.
  - *Run:* Low hunched Bloodborne-style sprint, rapid crisp stride, arms swept dynamically back/forward for momentum.
  - *Roll (`dodge`):** Blistering low quickstep/corkscrew slide (drops center of gravity sharply, steep diagonal tilt + swift 360° horizontal twist, coat whipping wide).
  - *Attack:* Dual-handed hunter combo—left arm whips forward in an overhand flask throw while torso twists into a crisp right-hand reverse dagger slash.

## 4. Performance Invariants

- Do **not** allocate `Vector3`, `Euler`, `Quaternion`, `Matrix4`, or materials inside `animateRig()`.
- Always reset all mutated pivot rotations/positions cleanly when exiting `dodgeProgress` or `spinProgress` so no residual tilt leaks into idle/run.
- Keep `animateRig` pure with respect to `opts` so both `Renderer3D` (combat) and `CharacterPreview3D` (menu) produce identical animations.
