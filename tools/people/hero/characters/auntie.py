"""The hero auntie: a Singaporean Chinese woman in her late fifties. An original, generic character built from
MakeHuman's CC0 base mesh and targets; not modelled on any real person."""

NAME = "auntie"
STATURE = 1.545  # metres, barefoot (women born in the late 1960s in Singapore average about 1.55 m)

MACRO = dict(gender=0.0, age=0.74, muscle=0.36, weight=0.58, height=0.5, proportions=0.42, race={"asian": 1.0}, cup=0.52, firmness=0.25)

# (target, weight). "lr-" expands to the l- and r- targets.
DETAILS = [
    # a soft oval face, cheeks a little full and settled with age, the start of a jowl
    ("head/head-oval", 0.35),
    ("head/head-age-incr", 0.30),
    ("head/head-scale-horiz-decr", 0.35),
    ("chin/chin-height-incr", 0.18),
    ("chin/chin-prominent-incr", 0.15),
    ("forehead/forehead-scale-vert-decr", 0.45),
    ("head/head-back-scale-depth-decr", 0.25),
    ("forehead/forehead-temple-decr", 0.20),
    ("cheek/lr-cheek-trans-down", 0.25),
    ("cheek/lr-cheek-bones-incr", 0.20),
    ("chin/chin-jaw-drop-incr", 0.15),
    ("neck/neck-double-incr", 0.20),
    ("mouth/mouth-laugh-lines-in", 0.25),
    ("mouth/mouth-upperlip-volume-decr", 0.22),
    ("mouth/mouth-lowerlip-volume-decr", 0.05),
    ("mouth/mouth-scale-horiz-incr", 0.15),
    ("mouth/mouth-upperlip-height-incr", 0.08),
    ("mouth/mouth-scale-depth-decr", 0.30),
    ("mouth/mouth-lowerlip-ext-up", 0.25),
    ("mouth/mouth-philtrum-volume-incr", 0.3),
    ("mouth/mouth-cupidsbow-incr", 0.3),
    # eyes: open and gentle, slight bags
    ("eyes/lr-eye-bag-incr", 0.30),
    ("eyes/lr-eye-scale-incr", 0.55),
    ("eyes/lr-eye-epicanthus-in", 0.35),
    ("eyes/lr-eye-eyefold-down", 0.35),
    ("eyes/lr-eye-corner2-down", 0.15),
    ("eyes/lr-eye-height2-incr", 0.35),
    ("eyes/lr-eye-height3-incr", 0.15),
    # nose: low bridge, soft rounded tip, modest width
    ("nose/nose-point-width-incr", 0.15),
    ("nose/nose-hump-decr", 0.20),
    ("nose/nose-scale-vert-incr", 0.12),
    ("nose/nose-volume-incr", 0.10),
    ("nose/nose-flaring-incr", 0.35),
    ("nose/nose-nostrils-width-incr", 0.30),
    ("nose/nose-width3-incr", 0.25),
    ("ears/lr-ear-lobe-incr", 0.30),
    # body: soft middle, sloping shoulders, slim wrists and ankles
    ("stomach/stomach-tone-decr", 0.22),
    ("torso/measure-waist-circ-incr", 0.20),
    ("torso/measure-shoulder-dist-decr", 0.20),
    ("torso/torso-vshape-decr", 0.25),
    ("hip/hip-scale-horiz-incr", 0.10),
    ("buttocks/buttocks-volume-decr", 0.20),
    ("arms/lr-upperarm-fat-incr", 0.25),
    ("arms/lr-upperarm-muscle-decr", 0.30),
    ("legs/lr-lowerleg-muscle-decr", 0.15),
]

# The age sculpt (tools/people/hero/sculpt.py): 0 none, 1 a face of about seventy.
SCULPT = dict(nasolabial=0.8, marionette=0.7, jowl=0.8, eye_bag=0.65, tear_trough=0.4, hood=0.5, temple=0.5, buccal=0.4,
              brow_drop=0.45, lip_thin=0.15, corner_drop=0.22, neck=0.55, asymmetry=1.0, nose_droop=0.25, seed=3)

# Skin (tools/people/hero/skin.py)
SKIN = dict(tone=(186, 154, 137), age=58, sun=0.6, oil=0.62, flush=0.45, seed=7)

# Eyes (tools/people/hero/build_eyes.py): dark brown
EYES = dict(iris=(52, 30, 18), age=58, seed=11)

# The face at rest (expression shapes held all the time): relaxed upper lids, lips together.
REST = {"blinkL": 0.09, "blinkR": 0.07, "jawOpen": -0.06, "smile": 0.05}
