#!/usr/bin/env python3
"""Writes the shot list of the motion sheet: tools/people/shots/motion.json.
  python3 tools/people/motion_shots.py [--bare]      (--bare: no clothes or carried things, while those are in work)
Then: HERO_CACHE=motion node tools/people/motion_capture.mjs motion ; python3 tools/people/sheet.py hero_motion
Flags are read by HeroLife.applyShot (src/game/people/hero/heroLife.ts)."""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BARE = {"clothes": False, "props": False} if "--bare" in sys.argv else {}
T = 1.2  # the walk clip's cycle, seconds
LINE = "ni3 hao3, chi1 bao3 le ma?"
S = {}


def shot(name, cam, w, h, flags=None, **kw):
    S[name] = dict({"cam": cam, "w": w, "h": h, "flags": dict(BARE, **(flags or {}))}, **kw)


# walk: one cycle from the side over ground marks that move at her walking speed
for i in range(8):
    t = round(i * T / 8, 4)
    shot(f"walk{i}", {"pos": [0, 0.95, 5.4], "target": [0, 0.78, 0], "fov": 17}, 430, 760, {"floor": True}, yaw=90, clip="walk", t=t)
    shot(f"feet{i}", {"pos": [0, 0.62, 2.3], "target": [0, 0.06, 0], "fov": 17}, 560, 330, {"floor": True}, yaw=90, clip="walk", t=t)
    shot(f"raw{i}", {"pos": [0, 0.62, 2.3], "target": [0, 0.06, 0], "fov": 17}, 560, 330, {"floor": True, "gait": {"footLock": 0, "stride": 1, "cadence": 1}}, yaw=90, clip="walk", t=t)
# standing: eight seconds of idle life
for i, t in enumerate([0.5, 2.5, 4.5, 6.5, 8.5]):
    shot(f"idle{i}", {"pos": [1.5, 1.15, 3.4], "target": [0, 0.84, 0], "fov": 24}, 430, 760, {"sim": t, "seed": 5}, clip="idle", t=0)
# a blink, 30 ms apart and then its slower opening
EYES = {"pos": [0.0, 1.455, 0.46], "target": [0, 1.452, 0.1], "fov": 9}
for i, ms in enumerate([0, 30, 60, 90, 150, 210]):
    shot(f"blink{i}", EYES, 640, 250, {"blink": ms / 1000, "gaze": "camera"})
HEAD = {"pos": [0.0, 1.46, 0.95], "target": [0, 1.43, 0.06], "fov": 19}
for k, (n, g) in enumerate((("left", [0.9, 1.5, 1.2]), ("right", [-0.9, 1.5, 1.2]), ("up", [0.1, 2.0, 1.0]), ("down", [-0.1, 0.95, 0.75]), ("near", [0.0, 1.44, 0.36]))):
    shot(f"gaze{k}_{n}", HEAD, 480, 560, {"gaze": g})
for k, n in enumerate(("rest", "smile", "smileOpen", "concern", "browsUp", "thinking")):
    shot(f"mood{k}_{n}", HEAD, 480, 560, {"mood": n, "gaze": "camera"})
MOUTH = {"pos": [0.0, 1.415, 0.5], "target": [0, 1.405, 0.1], "fov": 17}
for i, (lab, t) in enumerate([("n-i", 0.33), ("h-a-", 0.60), ("-o", 0.76), ("ch-", 1.07), ("b-", 1.335), ("-ao", 1.47), ("le", 1.74), ("m-", 1.85), ("-a?", 1.93)]):
    shot(f"say{i}", MOUTH, 420, 400, {"say": LINE, "sayT": t, "gaze": "camera"})
json.dump(S, open(os.path.join(HERE, "shots", "motion.json"), "w"), indent=1)
print(len(S), "shots")

# ---- the sheet (numbers from tools/people/motion_measure.mjs, if it has been run)
REPO = os.path.dirname(os.path.dirname(HERE))
mp = os.path.join(REPO, "out", "hero", "motion_walk.json")
m = json.load(open(mp)) if os.path.exists(mp) else None
num = []
if m:
    num.append(f"Walk (crowd clip 'walk', {m['duration']:.2f} s a cycle, on her legs): the planted foot stands still at {m['clipSpeed']:.2f} m/s as recorded. With her style (stride x{m['style']['stride']}, cadence x{m['style']['cadence']}, "
               f"arm swing x{m['style']['armSwingL']}) the game must move her at walkSpeed = {m['walkSpeed']:.3f} m/s: {m['cadenceStepsPerMin']:.0f} steps a minute, {m['stride'] / 2:.2f} m a step.")
    num.append(f"Foot slide per stance: {m['clipSlideMm']:.0f} mm in the clip as recorded on her skeleton (sole between {m['clipSinkMm']:.0f} and +{m['clipFloatMm']:.0f} mm of the floor while planted); "
               f"{m['lockedSlideMm']:.1f} mm with the foot lock (sole within {max(abs(m['lockedSinkMm']), abs(m['lockedFloatMm'])):.1f} mm of the floor; leg solve misses its target by at most {m['ikMissMm']:.1f} mm). Stance {m['stance'] * 100:.0f}% of the cycle.")
num += [
    "Breath: 14 a minute at rest, each one's length +/-16% and depth +/-28%, in 38% / out 45% / rest 17%; about one in sixteen is a deeper one. Trunk, shoulders (1 degree) and a counter-nod of the head.",
    "Blink: 75 ms closing, 35 ms shut, 160 ms opening (270 ms); every 1.9 to 7 s (mean 3.8 s; x0.7 while speaking), 12% doubles, 18% not quite closed, right lid 6 ms behind the left; 70% of gaze shifts over 22 degrees bring one.",
    "Gaze: eye jumps last 22 ms + 2.4 ms per degree; the head takes 55% of a shift beyond 4 degrees (80% upward) on a critically damped spring (6.5 /s); fixation jumps of up to 0.25 degrees every 0.35 to 1.25 s; eyes hold their target while the head moves.",
    "Speech: pinyin to 8 mouth channels by dominance blending, 3.6 syllables a second by default (third tone x1.22, neutral x0.62), b/p/m always shut the lips. The line shown: \"" + LINE + "\" (2.5 s).",
    "Cost: one hero, per frame: about 75 quaternion compares, two leg solves, 23 shape channels; no allocation in this code (the eye's look() makes one matrix).",
]
row = lambda pre, n, caps, h: {"h": h, "items": [{"img": f"motion/{pre}{i}" if isinstance(caps[i], str) and not caps[i].startswith("@") else f"motion/{pre}{i}", "cap": caps[i]} for i in range(n)]}
gz = ["left", "right", "up", "down", "near (36 cm)"]
gzn = ["left", "right", "up", "down", "near"]
md = ["rest", "smile", "smileOpen", "concern", "browsUp", "thinking"]
sy = ["ni (i)", "hao (a)", "hao (-o)", "chi (ch-)", "bao (b: lips shut)", "bao (a)", "le", "ma (m: lips shut)", "ma (a)"]
sheet = {
    "title": "Hero person: motion and life (stage 6)",
    "sub": "Everything here is added after the animation mixer by src/game/people/hero/heroLife.ts (gait in heroGait.ts, speech in heroSpeech.ts). Stills from the workshop; each strip is one piece of motion in time order.",
    "rows": [
        {"h": 560, "items": [{"img": f"motion/walk{i}", "cap": f"walk, t = {i * T / 8:.2f} s" + (" (ground marks move at walkSpeed)" if i == 0 else "")} for i in range(8)]},
        {"h": 150, "items": [{"img": f"motion/raw{i}", "cap": "clip as recorded: the planted foot leaves its line" if i == 0 else ""} for i in range(8)]},
        {"h": 150, "items": [{"img": f"motion/feet{i}", "cap": "with the foot lock: red line = left ball of foot, blue = right" if i == 0 else ""} for i in range(8)]},
        {"h": 430, "items": [{"img": f"motion/idle{i}", "cap": f"standing, {t} s" } for i, t in enumerate([0.5, 2.5, 4.5, 6.5, 8.5])] + [{"img": f"motion/gaze{i}_{gzn[i]}", "cap": "gaze " + gz[i]} for i in range(5)]},
        {"h": 150, "items": [{"img": f"motion/blink{i}", "cap": f"blink, {ms} ms"} for i, ms in enumerate([0, 30, 60, 90, 150, 210])]},
        {"h": 400, "items": [{"img": f"motion/mood{i}_{md[i]}", "cap": md[i]} for i in range(6)]},
        {"h": 250, "items": [{"img": f"motion/say{i}", "cap": sy[i]} for i in range(9)]},
    ],
    "numbers": num,
    "differs": [
        "Flesh and cloth do not move on their own: no soft-tissue lag, the blouse and slacks keep their baked folds through the stride, and the breath only tilts the trunk (no chest or belly volume: needs a breath shape on body and blouse).",
        "The walk is one 1.2 s loop: every stride is the same, there is no start, stop, turn or slope, and the toes and sandal sole do not flex at push-off beyond what the clip has.",
        "Face shapes are whole-face units: the smile is one symmetric shape with no cheek lift into the lower lid, no deepening of the fold beside the mouth and no crow's feet from it; brow shapes are weak; lips never stick, roll or wet.",
        "Speech is built from spelling, not from a voice: rhythm is regular, tones change only length, the tongue and teeth do not articulate (l, n, d, t), and there is no breath before a phrase.",
        "Eyes: the lids do not bulge over the cornea as the eye turns, the lower lid does not rise with a smile beyond the squint shape, the pupil follows a light level given by the game rather than the scene.",
        "Standing: the weight shift moves hips over planted feet but never re-places a foot; arms hang as the clip has them (the left wrist is twisted in the idle clip on this rig).",
        "Large gaze shifts turn head and neck only (no shoulders or trunk beyond about 60 degrees). The jog clip is not foot-locked (it has a flight phase).",
    ],
    "refs": ["no footage could be viewed from the build machine: judged against general knowledge of gait and blink timing, and says so"],
}
json.dump(sheet, open(os.path.join(HERE, "sheets", "hero_motion.json"), "w"), indent=1)
