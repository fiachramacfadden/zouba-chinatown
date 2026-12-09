"""Records for the ten units of the pilot stretch (URA plots on both sides of Pagoda St, t 77 to 110.6 m).

Elevation: the measured 71 Pagoda St record (am-heroshophouse, units/pagoda71.ts), scaled across to each
plot frontage. Paints and leaf states: chosen per unit from the dated Pagoda St photographs in
origin/refs-lookonly set7/street (2019-11-04 series by Dietmar Rabich and the 2025-02-24 series by
Bahnfrend, both CC BY-SA 4.0, look-only). Which paint belongs to which street number is NOT established
(the photographs were not matched to plots); the set reproduces the street's palette and mix, not each
house. Listed as such in the still-differs list.
"""

LEAF_1 = [('p', 0.64), ('p', 0.175), ('l', 0.7), ('p', 0.205)]
LEAF_2 = [('p', 0.6), ('p', 0.2), ('l', 0.62), ('p', 0.2)]

# paints: (wall, trim, accent or None, joinery, panel, sash, roof, floor tile, shop sign bg)
PALETTE = [
    # 71 Pagoda as measured: very pale pink, white trim, oxblood joinery
    dict(wall='#f4e7e6', trim='#f3f2ee', accent=None, joinery='#75362c', panel='#e6e5d2', sash='#eef0e8', fascia='#5a3a30', floor='#8c4a36'),
    # 73 Pagoda: saturated yellow, teal joinery, red panels, purple picked out
    dict(wall='#e5b43a', trim='#e9bd45', accent='#8d3f79', joinery='#17907c', panel='#b3262b', sash='#17907c', fascia='#3d2a20', floor='#7d3a2c'),
    # white with red accents, brown joinery (75 Pagoda)
    dict(wall='#f1efe9', trim='#f4f3ef', accent='#b3222c', joinery='#6a4a3a', panel='#d9d6c6', sash='#eceade', fascia='#4a3428', floor='#9a8c78'),
    # cream with green shutters (2019 4507)
    dict(wall='#efe3c8', trim='#f4ecd8', accent=None, joinery='#2f6b45', panel='#3d7a52', sash='#e9e4d6', fascia='#3b2b22', floor='#8b4b39'),
    # ochre-orange with green shutters (2019 4507)
    dict(wall='#d9893f', trim='#e9b06a', accent='#7a3d22', joinery='#2c6a50', panel='#3b7f62', sash='#2c6a50', fascia='#3a281f', floor='#7f4232'),
    # turquoise (2019 4507 right)
    dict(wall='#46b1a8', trim='#e9efe6', accent=None, joinery='#2a7f88', panel='#d8e8e4', sash='#f1f2ec', fascia='#2f2a26', floor='#8e8a80'),
    # salmon pink with white trim (2025 (03))
    dict(wall='#e9b2a3', trim='#f5eee6', accent=None, joinery='#7d3b30', panel='#f1e6da', sash='#f2efe8', fascia='#4a3026', floor='#8a4636'),
    # pale mint (2025 (01) left)
    dict(wall='#cfe2c9', trim='#f2f3ec', accent=None, joinery='#2f5d45', panel='#e7ece2', sash='#f3f3ee', fascia='#2f2b26', floor='#8f4c3a'),
    # orange-red (2025 (01) right, City Gift)
    dict(wall='#e0643b', trim='#f1d9c4', accent=None, joinery='#f3efe6', panel='#f3efe6', sash='#f3efe6', fascia='#3c2a22', floor='#7c3d2e'),
    # cream-yellow with white (2025 (02) left)
    dict(wall='#f0dc9e', trim='#f6f1e2', accent=None, joinery='#ffffff', panel='#f4f2ea', sash='#f4f2ea', fascia='#3a2c24', floor='#8a4a37'),
]

SIGNS = [
    ('#1b1410', '#d9b24a'), ('#7a1712', '#e6c45a'), ('#f1ead6', '#7a1712'), ('#15110d', '#d6b04c'), ('#b3262b', '#ffffff'),
    ('#0f3a6b', '#ffffff'), ('#1b1410', '#d9b24a'), ('#2a6a3a', '#ffffff'), ('#7a1712', '#ffe9a6'), ('#101010', '#e7c062'),
]

OPEN1 = [
    [1.5, 1.25, 1.45, 1.2, 0.0, 0.0],
    [1.4, 1.5, 0.0, 0.0, 1.3, 1.4],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    [1.45, 1.35, 1.5, 1.4, 1.2, 1.5],
    [0.0, 0.0, 1.4, 1.5, 0.0, 0.0],
    [1.2, 1.5, 1.4, 1.3, 1.5, 1.45],
    [0.0, 0.0, 0.0, 0.0, 0.3, 0.0],
    [1.5, 1.5, 0.0, 0.0, 0.0, 0.0],
    [1.35, 1.45, 1.4, 1.5, 1.3, 1.5],
    [0.0, 0.2, 0.0, 0.0, 0.0, 0.0],
]
OPEN2 = [
    [0, 0, 0, 0, 0, 0.12],
    [0, 0, 0, 0, 0, 0],
    [1.4, 1.5, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1.5, 1.4],
    [0, 0, 0, 0, 0, 0],
    [1.3, 1.45, 1.5, 1.4, 1.4, 1.5],
    [0, 0, 0, 0, 0, 0.2],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 1.5, 1.4, 0, 0],
]

AGE = [0.55, 0.6, 0.35, 0.7, 0.5, 0.45, 0.65, 0.4, 0.3, 0.6]


def record(i):
    p = PALETTE[i % len(PALETTE)]
    sg = SIGNS[i % len(SIGNS)]
    return {
        'paint': {'wall': p['wall'], 'trim': p['trim'], 'accent': p['accent'], 'joinery': p['joinery'], 'panel': p['panel'],
                  'sash': p['sash'], 'pier': p['wall'], 'fascia': p['fascia'], 'gutter': '#e9e8ec'},
        'floor_col': p['floor'],
        'storeys': [{'leaf': LEAF_1, 'open': OPEN1[i % 10]}, {'leaf': LEAF_2, 'open': OPEN2[i % 10]}],
        'shop': {'openW': 3.3, 'headH': 2.45, 'sign': {'bg': sg[0], 'fg': sg[1]}, 'door': p['fascia']},
        'age': AGE[i % 10],
        'seed': 61 + i * 2,
    }
