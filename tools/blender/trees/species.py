"""Species data for the Blender tree generator.

One dict per species. Botany from docs/trees/REFS.md (NParks Flora & Fauna Web, PROSEA, Kew POWO,
NParks Heritage Trees, NLB Infopedia) and the Trees.SG inventory (heights and girths of the trees
actually standing in the survey window). All lengths in metres. The game scales each variant to the
surveyed height of the tree it draws, so `height` is the typical street tree here.

Crown block:
  shape     'dome' | 'umbrella' | 'oval' | 'column' | 'cone'
  base      crown base as a fraction of height (lowest foliage)
  spread    crown diameter / height
  clumps    number of foliage clumps (branch clusters); fewer = more open crown with sky holes
  clumpR    clump radius as a fraction of crown radius
  shell     how much of each clump's foliage sits at its surface (0 solid .. 1 hollow shell)
  fill      attractor density (points per m^3 of clump)
Arch block (space colonisation, after Runions et al. 2007):
  fork      height of the first fork as a fraction of height
  scaffolds number of main limbs; rise = their angle above horizontal (deg)
  seg, infl, kill   segment length, influence and kill distances (m)
  tropism   pull up (+) or down (-) on every step; weep = extra droop at the crown rim
  pipe      pipe-model exponent; tipR = twig radius at the tips (m)
Leaf block:
  kind      'pinnate' | 'bipinnate' | 'palmate' | 'simple'
  length, width   size of one whole leaf (compound leaf incl. rachis) (m)
  leaflets  leaflets per leaf (pinnate / palmate); lw = leaflet length / width
  perShoot  leaves on one shoot; shootL = shoot length (m); hang = droop of the leaf (0..1)
  colours   upper (young flush, mature, old) and lower side, sRGB 0-255
"""

SPECIES = {
    "angsana": dict(
        name="Angsana", sci="Pterocarpus indicus", genera=["Pterocarpus"],
        height=19.0, girth=3.0, variants=3,
        crown=dict(shape="dome", base=0.28, spread=1.05, clumps=24, clumpR=0.29, shell=0.6, fill=3.4, flat=0.92),
        arch=dict(fork=0.2, scaffolds=5, rise=38, seg=0.32, infl=2.4, kill=0.37, tropism=0.05, weep=0.55, pipe=2.45, tipR=0.006, lean=0.04, bend=0.25),
        leaf=dict(kind="pinnate", length=0.22, width=0.13, leaflets=9, lw=2.1, perShoot=4, shootL=0.65, hang=0.7,
                  flush=(150, 178, 62), mature=(62, 98, 34), old=(48, 74, 28), lower=(122, 142, 84), gloss=0.55),
        bark=dict(pattern="fissured", base=(112, 104, 92), dark=(52, 46, 40), light=(156, 150, 138), tile=0.8, relief=1.0, buttress=0.55),
        litter=dict(leaf=(132, 110, 52), pod=(188, 160, 96), podSize=0.05, podShape="disc", flower=(236, 190, 40)),
    ),
    "yellowFlame": dict(
        name="Yellow Flame", sci="Peltophorum pterocarpum", genera=["Peltophorum", "Delonix", "Terminalia", "Cassia", "Senna"],
        height=14.0, girth=1.5, variants=3,
        crown=dict(shape="umbrella", base=0.38, spread=1.15, clumps=22, clumpR=0.26, shell=0.5, fill=2.4, flat=0.7),
        arch=dict(fork=0.24, scaffolds=4, rise=42, seg=0.3, infl=2.1, kill=0.34, tropism=0.12, weep=0.1, pipe=2.4, tipR=0.006, lean=0.05, bend=0.3),
        leaf=dict(kind="bipinnate", length=0.38, width=0.22, leaflets=8, lw=2.6, perShoot=4, shootL=0.55, hang=0.45,
                  flush=(156, 150, 70), mature=(52, 86, 30), old=(42, 66, 26), lower=(110, 128, 78), gloss=0.35),
        bark=dict(pattern="smooth", base=(128, 126, 118), dark=(78, 76, 70), light=(170, 168, 160), tile=0.8, relief=0.35, buttress=0.15),
        litter=dict(leaf=(150, 128, 60), pod=(96, 44, 30), podSize=0.08, podShape="flat", flower=(240, 196, 40)),
    ),
    "rainTree": dict(
        name="Rain Tree", sci="Samanea saman", genera=["Samanea", "Albizia", "Enterolobium", "Libidibia"],
        height=18.0, girth=3.2, variants=3,
        crown=dict(shape="umbrella", base=0.3, spread=1.8, clumps=30, clumpR=0.22, shell=0.55, fill=1.2, flat=0.55),
        arch=dict(fork=0.16, scaffolds=5, rise=28, seg=0.34, infl=2.6, kill=0.39, tropism=0.1, weep=0.05, pipe=2.35, tipR=0.006, lean=0.06, bend=0.45),
        leaf=dict(kind="bipinnate", length=0.3, width=0.22, leaflets=6, lw=1.8, perShoot=3, shootL=0.5, hang=0.35,
                  flush=(150, 176, 70), mature=(66, 104, 38), old=(52, 82, 30), lower=(130, 150, 96), gloss=0.3),
        bark=dict(pattern="flaky", base=(92, 86, 78), dark=(40, 36, 32), light=(140, 132, 120), tile=0.8, relief=0.9, buttress=0.35),
        litter=dict(leaf=(140, 120, 58), pod=(52, 34, 24), podSize=0.15, podShape="flat", flower=(222, 120, 150)),
        epiphytes=True,
    ),
    "trumpet": dict(
        name="Trumpet Tree", sci="Tabebuia rosea", genera=["Tabebuia", "Handroanthus", "Tecoma", "Spathodea", "Lagerstroemia", "Cratoxylum"],
        height=14.0, girth=1.3, variants=3,
        crown=dict(shape="oval", base=0.35, spread=0.75, clumps=16, clumpR=0.3, shell=0.6, fill=2.0, flat=1.0),
        arch=dict(fork=0.3, scaffolds=3, rise=55, seg=0.28, infl=1.6, kill=0.32, tropism=0.18, weep=0.05, pipe=2.4, tipR=0.006, lean=0.05, bend=0.2),
        leaf=dict(kind="palmate", length=0.3, width=0.3, leaflets=5, lw=2.4, perShoot=4, shootL=0.35, hang=0.4,
                  flush=(132, 160, 60), mature=(60, 92, 36), old=(48, 74, 30), lower=(120, 136, 86), gloss=0.4),
        bark=dict(pattern="furrowed", base=(120, 114, 104), dark=(64, 58, 52), light=(162, 156, 144), tile=0.8, relief=0.7, buttress=0.1),
        litter=dict(leaf=(146, 122, 60), pod=(80, 64, 44), podSize=0.25, podShape="rod", flower=(236, 160, 196)),
    ),
    "seaGutta": dict(
        name="Sea Gutta", sci="Planchonella obovata", genera=["Planchonella", "Pouteria", "Manilkara", "Mimusops", "Plumeria", "Mangifera", "Cerbera", "Melicope", "Saraca", "Citharexylum", "Barringtonia", "Garcinia", "Calophyllum"],
        height=11.0, girth=0.9, variants=2,
        crown=dict(shape="column", base=0.22, spread=0.55, clumps=18, clumpR=0.33, shell=0.45, fill=3.0, flat=1.0),
        arch=dict(fork=0.18, scaffolds=4, rise=62, seg=0.22, infl=1.3, kill=0.25, tropism=0.2, weep=0.0, pipe=2.5, tipR=0.005, lean=0.03, bend=0.15),
        leaf=dict(kind="simple", length=0.1, width=0.045, leaflets=1, lw=2.2, perShoot=8, shootL=0.3, hang=0.25,
                  flush=(120, 150, 60), mature=(40, 72, 30), old=(34, 58, 26), lower=(150, 120, 70), gloss=0.7),
        bark=dict(pattern="furrowed", base=(96, 90, 84), dark=(44, 40, 36), light=(138, 132, 124), tile=0.6, relief=0.6, buttress=0.05),
        litter=dict(leaf=(150, 110, 60), pod=(70, 50, 34), podSize=0.02, podShape="berry", flower=(230, 226, 200)),
    ),
    "tamalan": dict(
        name="Tamalan", sci="Dalbergia oliveri", genera=["Dalbergia", "Millettia", "Adinobotrys", "Lonchocarpus", "Chukrasia", "Khaya", "Swietenia", "Erythrophleum", "Aphanamixis"],
        height=14.0, girth=1.4, variants=2,
        crown=dict(shape="oval", base=0.3, spread=0.85, clumps=18, clumpR=0.28, shell=0.55, fill=2.1, flat=0.95),
        arch=dict(fork=0.25, scaffolds=4, rise=50, seg=0.3, infl=1.8, kill=0.34, tropism=0.08, weep=0.35, pipe=2.4, tipR=0.005, lean=0.06, bend=0.3),
        leaf=dict(kind="pinnate", length=0.24, width=0.11, leaflets=13, lw=2.6, perShoot=5, shootL=0.5, hang=0.7,
                  flush=(160, 182, 84), mature=(76, 112, 44), old=(58, 88, 36), lower=(136, 152, 100), gloss=0.3),
        bark=dict(pattern="flaky", base=(130, 124, 112), dark=(70, 64, 56), light=(170, 164, 150), tile=0.7, relief=0.6, buttress=0.15),
        litter=dict(leaf=(156, 132, 70), pod=(150, 120, 70), podSize=0.09, podShape="flat", flower=(240, 236, 220)),
    ),
    "madrasThorn": dict(
        name="Madras Thorn", sci="Pithecellobium dulce", genera=["Pithecellobium", "Tamarindus"],
        height=12.0, girth=1.8, variants=2,
        crown=dict(shape="dome", base=0.28, spread=1.1, clumps=20, clumpR=0.26, shell=0.55, fill=2.2, flat=0.8),
        arch=dict(fork=0.2, scaffolds=4, rise=40, seg=0.34, infl=2.0, kill=0.39, tropism=0.0, weep=0.3, pipe=2.4, tipR=0.005, lean=0.08, bend=0.4),
        leaf=dict(kind="bipinnate", length=0.12, width=0.1, leaflets=4, lw=1.6, perShoot=6, shootL=0.4, hang=0.4,
                  flush=(130, 160, 80), mature=(70, 98, 50), old=(56, 80, 40), lower=(126, 142, 104), gloss=0.2),
        bark=dict(pattern="furrowed", base=(100, 94, 88), dark=(50, 46, 42), light=(140, 134, 126), tile=0.7, relief=0.7, buttress=0.1),
        litter=dict(leaf=(150, 130, 70), pod=(170, 90, 90), podSize=0.12, podShape="rod", flower=(230, 230, 210)),
    ),
    "sterculia": dict(
        name="Common Sterculia", sci="Sterculia parviflora", genera=["Sterculia", "Cola", "Brachychiton", "Scaphium", "Couroupita", "Magnolia", "Michelia"],
        height=16.0, girth=1.1, variants=2,
        crown=dict(shape="cone", base=0.3, spread=0.6, clumps=16, clumpR=0.3, shell=0.5, fill=1.8, flat=1.0),
        arch=dict(fork=0.0, scaffolds=0, rise=10, seg=0.28, infl=1.6, kill=0.32, tropism=0.05, weep=0.2, pipe=2.5, tipR=0.006, lean=0.02, bend=0.15, leader=True),
        leaf=dict(kind="simple", length=0.22, width=0.09, leaflets=1, lw=2.5, perShoot=4, shootL=0.3, hang=0.5,
                  flush=(140, 164, 66), mature=(56, 92, 36), old=(46, 72, 30), lower=(130, 144, 96), gloss=0.5),
        bark=dict(pattern="smooth", base=(136, 130, 118), dark=(84, 80, 72), light=(176, 170, 158), tile=0.8, relief=0.3, buttress=0.45),
        litter=dict(leaf=(160, 120, 60), pod=(200, 80, 40), podSize=0.07, podShape="berry", flower=(230, 200, 150)),
    ),
    "goldenPenda": dict(
        name="Golden Penda", sci="Xanthostemon chrysanthus", genera=["Xanthostemon", "Tristaniopsis", "Syzygium", "Melaleuca", "Callistemon"],
        height=8.0, girth=0.6, variants=2,
        crown=dict(shape="oval", base=0.22, spread=0.7, clumps=14, clumpR=0.34, shell=0.45, fill=3.2, flat=1.0),
        arch=dict(fork=0.2, scaffolds=3, rise=60, seg=0.2, infl=1.2, kill=0.23, tropism=0.18, weep=0.0, pipe=2.5, tipR=0.004, lean=0.04, bend=0.15),
        leaf=dict(kind="simple", length=0.13, width=0.045, leaflets=1, lw=2.8, perShoot=5, shootL=0.22, hang=0.3,
                  flush=(160, 120, 70), mature=(44, 80, 32), old=(36, 64, 28), lower=(116, 134, 90), gloss=0.75),
        bark=dict(pattern="flaky", base=(132, 118, 104), dark=(76, 64, 54), light=(176, 160, 140), tile=0.5, relief=0.5, buttress=0.0),
        litter=dict(leaf=(150, 112, 60), pod=(110, 80, 50), podSize=0.015, podShape="berry", flower=(248, 200, 40)),
    ),
    "chengalPasir": dict(
        name="Chengal Pasir", sci="Hopea odorata", genera=["Hopea", "Shorea", "Anthoshorea", "Rubroshorea", "Dipterocarpus", "Agathis", "Podocarpus", "Polyalthia", "Elaeocarpus"],
        height=15.0, girth=1.2, variants=2,
        crown=dict(shape="cone", base=0.35, spread=0.65, clumps=16, clumpR=0.3, shell=0.5, fill=2.4, flat=1.0),
        arch=dict(fork=0.0, scaffolds=0, rise=15, seg=0.26, infl=1.5, kill=0.3, tropism=0.08, weep=0.15, pipe=2.5, tipR=0.005, lean=0.02, bend=0.15, leader=True),
        leaf=dict(kind="simple", length=0.11, width=0.045, leaflets=1, lw=2.6, perShoot=5, shootL=0.3, hang=0.4,
                  flush=(170, 130, 80), mature=(48, 84, 36), old=(40, 68, 30), lower=(118, 136, 92), gloss=0.6),
        bark=dict(pattern="flaky", base=(104, 96, 88), dark=(52, 46, 40), light=(146, 138, 126), tile=0.7, relief=0.6, buttress=0.3),
        litter=dict(leaf=(150, 120, 64), pod=(170, 140, 100), podSize=0.04, podShape="disc", flower=(240, 230, 200)),
    ),
    "tembusu": dict(
        name="Tembusu", sci="Cyrtophyllum fragrans", genera=["Cyrtophyllum", "Fagraea", "Dyera", "Alstonia"],
        height=15.0, girth=1.6, variants=2,
        crown=dict(shape="column", base=0.25, spread=0.55, clumps=18, clumpR=0.27, shell=0.55, fill=2.6, flat=1.0),
        arch=dict(fork=0.0, scaffolds=0, rise=20, seg=0.25, infl=1.5, kill=0.29, tropism=0.1, weep=0.1, pipe=2.5, tipR=0.005, lean=0.04, bend=0.25, leader=True),
        leaf=dict(kind="simple", length=0.1, width=0.035, leaflets=1, lw=2.9, perShoot=5, shootL=0.25, hang=0.3,
                  flush=(130, 160, 70), mature=(46, 82, 34), old=(38, 66, 28), lower=(112, 132, 86), gloss=0.55),
        bark=dict(pattern="deepfissure", base=(70, 62, 54), dark=(30, 26, 22), light=(116, 106, 94), tile=0.7, relief=1.2, buttress=0.2),
        litter=dict(leaf=(140, 110, 60), pod=(190, 70, 40), podSize=0.012, podShape="berry", flower=(240, 236, 210)),
    ),
    "banyan": dict(
        name="Malayan Banyan", sci="Ficus microcarpa", genera=["Ficus", "Artocarpus"],
        height=14.0, girth=2.6, variants=2,
        crown=dict(shape="dome", base=0.22, spread=1.35, clumps=28, clumpR=0.25, shell=0.5, fill=2.8, flat=0.8),
        arch=dict(fork=0.15, scaffolds=6, rise=34, seg=0.34, infl=2.1, kill=0.39, tropism=0.05, weep=0.2, pipe=2.35, tipR=0.005, lean=0.05, bend=0.45),
        leaf=dict(kind="simple", length=0.08, width=0.04, leaflets=1, lw=2.0, perShoot=4, shootL=0.25, hang=0.3,
                  flush=(140, 166, 70), mature=(46, 84, 34), old=(38, 66, 28), lower=(112, 134, 86), gloss=0.65),
        bark=dict(pattern="smooth", base=(142, 136, 124), dark=(86, 80, 72), light=(180, 174, 162), tile=0.8, relief=0.4, buttress=0.8),
        litter=dict(leaf=(150, 120, 62), pod=(120, 60, 80), podSize=0.01, podShape="berry", flower=(0, 0, 0)),
    ),
    # palms: built by palm() in build.py, not by space colonisation
    "royalPalm": dict(
        name="Royal Palm", sci="Roystonea oleracea / R. regia", genera=["Roystonea", "Archontophoenix", "Satakentia", "Washingtonia", "Livistona", "Cocos", "Elaeis", "Bentinckia"],
        height=16.0, girth=1.7, variants=3, palm=True,
        palmd=dict(trunkR=0.28, bulge=0.25, shaft=2.2, shaftR=0.26, fronds=18, frondL=4.3, pinnae=110, pinnaL=0.85, pinnaW=0.045, plumose=0.75, droop=0.5, rings=0.12),
        leaf=dict(kind="palm", length=0.85, width=0.045, flush=(110, 140, 60), mature=(62, 98, 40), old=(120, 110, 60), lower=(100, 126, 70), gloss=0.5),
        bark=dict(pattern="palm", base=(170, 166, 156), dark=(120, 116, 108), light=(196, 192, 182), tile=0.8, relief=0.3, shaft=(96, 132, 58)),
        litter=dict(leaf=(150, 130, 80), pod=(120, 60, 40), podSize=0.012, podShape="berry", flower=(230, 220, 180)),
    ),
    "manilaPalm": dict(
        name="Manila Palm", sci="Adonidia merrillii", genera=["Adonidia", "Areca", "Veitchia", "Ptychosperma", "Wodyetia", "Dypsis", "Cyrtostachys", "Drymophloeus", "Brassiophoenix", "Dictyosperma", "Actinorhytis", "Calyptrocalyx", "Pritchardia", "Licuala", "Caryota"],
        height=7.0, girth=0.65, variants=3, palm=True,
        palmd=dict(trunkR=0.11, bulge=0.05, shaft=0.9, shaftR=0.11, fronds=11, frondL=1.8, pinnae=70, pinnaL=0.55, pinnaW=0.035, plumose=0.1, droop=0.75, rings=0.06),
        leaf=dict(kind="palm", length=0.55, width=0.035, flush=(120, 150, 64), mature=(66, 104, 42), old=(130, 120, 60), lower=(104, 130, 72), gloss=0.5),
        bark=dict(pattern="palm", base=(150, 146, 136), dark=(96, 92, 84), light=(186, 182, 172), tile=0.6, relief=0.4, shaft=(104, 138, 62)),
        litter=dict(leaf=(150, 130, 80), pod=(200, 40, 30), podSize=0.03, podShape="berry", flower=(230, 220, 180)),
    ),
}
