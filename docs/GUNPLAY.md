# Gunplay in You Can't Hide: how it is built, so another VR game can feel the same

This is the gun handling from BREACHLINE / You Can't Hide (Quest, WebXR, three.js), written up so it can be rebuilt in another
engine (Wonderland Engine for Nineties Action Hero). Every number below is the one the game ships with. They were tuned in the
headset over many builds, so start from them exactly and only change one thing at a time.

Source of truth: `public/js/game.js` (hands, grabbing, firing, holsters), `public/js/actors.js` (gun points, hand and arm rig),
`public/js/m4.js` (rifle and pistol models), `public/js/core/weapon.js` (ammo and fire rules).

## 1. The one idea that makes the hands look right

**The gun follows the controller. The hand you see follows the gun.**

Most VR shooters that "don't look right" draw the hand mesh where the controller is and then try to place the gun in it. Small
offsets in how each person holds a controller, how each headset reports its grip pose, and the gun's own shape then show up as a
hand floating beside the grip or a gun sticking through the palm.

You Can't Hide does it the other way round, every frame:

1. Read the controller's **grip pose** (position + rotation).
2. Place the gun from that pose (one hand) or from the line between both hands (two hands).
3. Draw each hand **locked onto a fixed point of the gun**, with the gun's rotation, wherever the real controller is.
4. Curl the fingers to a fixed pose for that grip (index on the trigger, the rest wrapped).

The player's real hand may be a centimetre off. Nobody can see that. Everybody sees a hand that is off the grip.

## 2. Frames and units

- Metres. Right-handed, +y up, **-z forward** (the same in three.js and Wonderland Engine).
- **Controller (hand) frame:** the WebXR *grip* pose, not the target ray. Back of the hand up (+y), fingers forward (-z).
- **Gun frame:** muzzle toward -z, +y up through the sights, **origin at the top of the pistol grip** (where the web of the hand
  sits). Every gun model is converted into this frame when it loads (the M4 comes in centimetres with the muzzle toward +z:
  `gun = (-x, y, -z) * 0.01 + (0, 0, -0.143)`).
- Every attach point is stored **in the gun's own frame**, so it moves, turns and scales with the gun.

### Attach points (gun frame, metres)

| Point | Rifle | Pistol | What uses it |
|---|---|---|---|
| `muzzle` | (0, 0.05, -0.65) | (0, 0.045, -0.15) | bullet origin, muzzle flash |
| `light` | (0.04, 0.05, -0.45) | (0, 0.02, -0.15) | flashlight spot |
| `magwell` | (0, -0.05, -0.1) | (0, -0.09, 0.03) | magazine goes in here |
| `rack` | (0, 0.078, 0.075) | top of the slide, rear | charging handle / slide grab |
| `fore` | (0, -0.035, -0.15) | none | support-hand grip |
| `grip` | (0, -0.06, 0.035) | none | where the gun hand wraps |

For the real models these are measured from the mesh when it loads (`m4.js`: muzzle at the barrel tip, magwell under the receiver,
rack at the back of the charging handle, and so on), so they stay right if the model changes.

## 3. Holding a gun

### One hand

```js
gun.position = hand.pos
gun.quaternion = hand.quat
if (pistol) gun.quaternion *= PISTOL_TILT   // rotate -0.3 rad about the gun's X axis
```

`PISTOL_TILT`: a controller is held at a steeper angle than a pistol grip, so without it the pistol points at the floor when your
wrist is relaxed. The rifle needs none.

### Two hands (rifle)

The support hand grabs the foregrip zone. From then on the rifle is aimed **from the gun hand toward the support hand**:

```js
up = (0, 1, 0) rotated by gunHand.quat
target = supportHand.pos - up * 0.02            // aim a little under the support hand: it sits under the handguard
gun.quaternion = lookAt(gunHand.pos, target, up) // a lookAt whose -z points at the target
gun.position = gunHand.pos
```

The gun hand's own rotation only supplies "up", so a two-handed rifle is steady and the sights line up naturally.

### Drawing the hands on the gun

```js
GRIP_AT = { rifle: (0, -0.035, 0.02), pistol: (0, -0.03, 0.012), fore: (0, -0.035, 0) }   // gun frame

gun hand:     rot = gun.quat (pistol: gun.quat * inverse(PISTOL_TILT))
              pos = gun.localToWorld(GRIP_AT[kind])          // pistol: divide GRIP_AT by the pistol's scale first
support hand: rot = gun.quat
              pos = gun.localToWorld(gun.fore + GRIP_AT.fore)
```

`GRIP_AT` is "where the controller origin would be for a proper grip", measured in the gun's frame. The arm IK (section 9) then
reaches for these locked positions, not the controllers.

### Finger poses (0 = open, 1 = fully curled)

`i` = index, `g` = middle, ring and little fingers together, `t` = thumb.

| Holding | i | g | t |
|---|---|---|---|
| gun hand | 0.3 + 0.5 x trigger | 0.95 | 0.85 |
| support hand on foregrip / pump / second hand on a hammer | 0.75 | 0.85 | 0.5 |
| magazine, grenade | 0.8 | 0.88 | 0.7 |
| pinching the charging handle | 0.9 | 0.9 | 0.8 |
| sledgehammer (whole fist) | 0.9 | 0.95 | 0.8 |
| small tool (door cam, cutters) | 0.55 | 0.85 | 0.6 |
| empty hand | max(trigger touched ? 0.22 : 0.05, trigger x 0.95) | 0.08 + grip x 0.87 | thumb resting ? 0.55 : 0.1 |

Curl angles per joint (radians at full curl): index `[1.25, 1.5, 0.95]`, other fingers `[1.4, 1.65, 1.05]`. Each joint turns only
about its own finger's bend axis, so fingers never twist about their length.

Ease toward the target pose rather than snapping (the game blends per frame).

## 4. Grabbing: zones, highlight and the grip button

Everything you can grab is a **zone**: a point (on the body or on a held gun) and a radius. **One function decides which zone a
hand is in, and both the highlight and the grab use it**, so you always grab exactly what is lit.

| Zone | Radius | Where |
|---|---|---|
| rifle (holster) | 0.22 | slung across the chest |
| pistol (holster) | 0.20 | right hip |
| pouch (magazines) | 0.17 | left side of the belt |
| radio (menu) | 0.14 | left shoulder |
| flashbang / smoke | 0.12 | belt |
| night vision | 0.17 | helmet |
| role gear (back slots) | 0.20 | over each shoulder, behind the head |
| on a held gun: charging handle | 0.11 | `gun.rack` |
| on a held rifle: foregrip | 0.20 | `gun.fore` |

Body zones (`RIG`, head-relative: x right, y down from the eyes, z back):

```js
pistol [0.24, -0.72, 0.02]   rifle [0, -0.76, -0.2]    pouch [-0.2, -0.62, -0.16]
radio [-0.13, -0.3, -0.1]    flash [0.155, -0.62, -0.1] smoke [0.04, -0.62, -0.11]
back slots [-0.17, -0.22, 0.2] and [0.17, -0.22, 0.2]
```

They turn with the **body's** yaw, which lags behind the head, **not the head's yaw**. Otherwise the holster runs away from your
hand when you glance sideways. They also move back with the body as you look down.

Holstered guns are drawn at their zone (rifle rotation `(0, 1.45, 0.25)` order ZYX, pistol `(-1.5, 0, 0)` XYZ, applied after the
head's yaw; the position follows the body), so you reach for what you see.

Feedback when a hand enters a zone: a translucent green sphere (radius 0.06, opacity 0.32, drawn over everything), a small label
11 cm above it, and a 15 ms haptic tick (strength 0.25).

**Grip button rules:**

- Guns and role gear **toggle**. Press grip in the zone to take it; press grip again with that hand to put it back. You don't have
  to hold grip all mission.
- Support grips (foregrip, pump, second hand on a hammer), magazines and grenades are **held**. Let go of grip and the support
  hand comes off, the magazine goes back to the pouch, the grenade is thrown with the hand's velocity x 1.3 (+0.6 m/s up).

## 5. Firing, recoil and the sight

- **Shot:** from `gun.muzzle`, along the gun's -z with a tiny spread (+/-0.004 on x and y before normalising). Server-side hit test;
  the client draws a tracer at once (a line, 0.07 s).
- **Trigger:** fires above 0.6 of trigger travel. Semi-auto fires on the edge; auto fires while held at the gun's interval
  (rifle 0.085 s, 30 rounds; pistol 0.1 s, 17 rounds). One shot sound per bullet, never layered.
- **Recoil:** each shot adds `kick += (twoHanded ? 0.03 : 0.07) * recoilFactor` (rifle 1, pistol 1.6). Every frame:
  `kick *= exp(-14 * dt)`, the gun rotates up by `kick` radians about its X axis and slides back `kick * 0.25` m along its +z.
  Because the hands are drawn on the gun, they kick with it.
- **Muzzle flash:** visible 0.045 s.
- **Haptics:** shot 1.0 / 50 ms on the gun hand; 0.5 / 40 ms on the support hand.
- **Sight:** the printed reticle in the sight model is removed. The game draws its own reticle **at the point of aim** (far along
  the barrel line), seen through the sight window. That way it lines up for whichever eye looks through it.
- **Sight housing:** draw it solid (cut-out alpha, `alphaTest 0.5`), not blended. A blended housing goes see-through and sorts
  wrongly against windows and other glass. Only the lens is clear.
- **Flashlight:** a spotlight at `gun.light` aiming down the barrel. Intensity 16, range 30 m, cone 0.44 rad, penumbra 0.8,
  decay 1.6, warm white `#fff2dd`. Toggled with A/X on the free hand.
- **Arm shake:** when the player is hurt, a small sway is added to the gun's rotation (two sines per axis). Because the hands follow
  the gun, it reads as the arms shaking.

## 6. Reloading

- **Eject:** A/X on the gun hand drops the magazine (sound, 30 ms haptic).
- **New magazine:** grab at the pouch (grip held); the magazine sits in the hand at the hand's pose.
- **Insert:** when the hand is within **0.10 m of `gun.magwell`**, it seats. Insert sound, haptics 0.8 / 40 ms on the magazine
  hand and 0.5 / 40 ms on the gun hand.
- **Chamber:** if the bolt locked back on an empty magazine, either press B/Y (bolt release) or grab the charging handle zone
  (0.11 m) and pull back **4.5 cm** along the gun's +z (rack sound, 0.8 / 50 ms + 0.4 / 50 ms).
- **Fire selector:** thumbstick click on the gun hand (rifle).

## 7. Shotgun, hammer, shield: props held in a fist

The same "draw the hand on the object" rule, for things without a pistol grip.

```js
FIST = (0, -0.025, 0.015)    // hand frame: where a closed fist's hole is, the spot the rifle's grip sits in
fistAt(hand) = hand.pos + FIST rotated by hand.quat
```

- **Sledgehammer:** handle through the fist, head up out of its top. The model's handle runs along -z, so it is turned
  **1.22 rad (70 degrees) about X**, the pistol-grip slant. Two hands: the handle runs from the first fist through the second; both
  hands are drawn on it. A swing counts when the hand passes 2.6 m/s with the head near a door.
- **Shotgun:** its wrist (just behind the trigger guard, model point `(0, 0.05, -0.015)`) sits in the fist, like the rifle's grip, so
  the index finger reaches the trigger. The gun hand stays locked on the wrist however the gun is aimed.
- **Pump:** the pump (`(0, 0.062, -0.46)` on this model) is a grab zone of 0.14 m. The pump hand cups it from below: the line
  through its fist runs along the barrel, its palm faces up, rolled 25 degrees toward that hand's side. It is built from two
  basis triads (palm side + fist line in the hand frame mapped onto up + forward in the gun frame) rather than guessed angles,
  because the left and right hands' palms face opposite ways. Racking: slide the hand back 9 cm along the barrel and forward again.
- **Riot shield:** drawn solid with a clear window, its back toward you, 15% larger than the model.

## 8. Testing: in a headset simulator, then on the headset

Build a headless headset test (Playwright + a fake WebXR device) that can place hands and press buttons. Each mechanic here has
one: draw from the holster, two-hand lock, pump reload, insert magazine. Then check the feel on the Quest. Grips can't be judged
in a flat screenshot.

## 9. Arms and body

The player sees their own body with arms. Each arm is a two-bone IK chain (shoulder, elbow, hand) reaching for the **locked** hand
position from section 3. It may stretch up to 1.75x so it never visibly detaches from the gun.

## 10. Pitfalls we hit (save yourself the builds)

- **Target ray instead of grip pose:** the gun points along the laser, not the hand, and every grip is off by 30-40 degrees. Use the
  grip pose.
- **Drawing the hand at the controller:** see section 1.
- **Attach points in world space:** they break the moment the gun is scaled (the pistol is drawn at 1.256x) or rotated. Keep them in
  the gun frame and transform every frame.
- **Holsters following the head:** see section 4.
- **A separate test for "near the zone" and "grab":** they drift apart and you grab something other than what is lit. Use one.
- **Hold-to-carry for guns:** tiring and players drop them. Toggle.
- **Layered shot sounds:** one shot = one sound, or single fire sounds like a burst.
- **Blended sight models:** see section 5.

## 11. Assets used (credit as in this game's CREDITS)

- **Rifle:** M4A1 by bobeer, CC BY 4.0 (`models/m4/`). The magazine is cut out of the receiver so it can drop.
- **Pistol:** Sketchfab Standard licence: allowed in your own games, never shipped as a standalone file. Ship it obfuscated (`tools/obf_glb.py`).
- **Shotgun, sledgehammer, riot shield:** `models/props/`, each with its licence line in `models/props/LICENSE.md`.
- **Gun sounds:** listed in `CREDITS.md` with their licences. The Pixabay files ship obfuscated as `.blx` (`tools/obf_audio.py`).

## Porting to Wonderland Engine

The maths is engine-independent. The three.js calls used above have direct equivalents on Wonderland's `Object3D`:
- reading the grip pose: Wonderland's input component bound to the grip pose, not the target ray
- `localToWorld(p)`: `transformPointWorld`
- `quaternion.copy` / `multiply`: glMatrix `quat.copy` / `quat.multiply`
- `lookAt`: build the rotation from forward and up (glMatrix `mat3` from the basis, then `quat.fromMat3`)

Check the exact method names against the Wonderland version you use.
