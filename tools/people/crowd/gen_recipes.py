"""Writes recipes/*.json for the street crowd from the roster below (who walks Pagoda Street on a weekday or a
Saturday afternoon: Chinese, Malay and Indian Singaporeans of every age, office workers at lunch, aunties and
uncles, students, children, Western tourists). Every asset is CC0 or CC-BY (licences.py; credits in SOURCES.md).

  python3 tools/people/crowd/gen_recipes.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))

RACE = {
    'chinese': {'asian': 0.95, 'caucasian': 0.03, 'african': 0.02},
    'malay': {'asian': 0.72, 'caucasian': 0.1, 'african': 0.18},
    'indian': {'asian': 0.12, 'caucasian': 0.5, 'african': 0.38},
    'white': {'asian': 0.02, 'caucasian': 0.96, 'african': 0.02},
    'eurasian': {'asian': 0.5, 'caucasian': 0.48, 'african': 0.02},
}
SKIN_KIND = {'chinese': 'asian', 'malay': 'asian', 'indian': 'caucasian', 'white': 'caucasian', 'eurasian': 'caucasian'}
SKIN_TINT = {'malay': [0.86, 0.74, 0.63], 'indian': [0.6, 0.46, 0.36]}
AGE = {'child': 0.17, 'young': 0.46, 'adult': 0.64, 'elder': 0.9}
SKIN_AGE = {'child': 'young', 'young': 'young', 'adult': 'middleage', 'elder': 'old'}
HAIR = {'black': [0.045, 0.038, 0.032], 'darkbrown': [0.09, 0.06, 0.04], 'brown': [0.2, 0.13, 0.08],
        'blonde': [0.5, 0.38, 0.22], 'grey': [0.36, 0.35, 0.34], 'saltpepper': [0.16, 0.155, 0.15]}


def c(asset, slot, tint=None, pattern=None, prt=None):
    d = {'asset': f'{asset}/{asset}.mhclo', 'slot': slot}
    if tint:
        d['tint'] = tint
    if pattern:
        d['pattern'] = pattern
    if prt:
        d['print'] = prt
    return d


def pr(kind, colour, size=0.22, drop=0.1):
    """A plain chest graphic (no words or logos): sun, bands, dots, ring, wave."""
    return {'kind': kind, 'colour': colour, 'size': size, 'drop': drop}


def stripes(col, per_m=24, duty=0.5):
    return {'type': 'stripes', 'per_m': per_m, 'colour': col, 'duty': duty}


def checks(col, per_m=16, duty=0.55):
    return {'type': 'checks', 'per_m': per_m, 'colour': col, 'duty': duty}


# name, sex, eth, age, roles, (top kind, bottom kind) palette keys, hair, hair colour, clothes, extra phenotype
P = [
    ('mh_cm_polo_shorts', 'm', 'chinese', 'adult', ['ped', 'tourist'], ('polo', 'shorts'), 'short02', 'black',
     [c('namuhekam_male_polo_shirt', 'top', [0.55, 0.62, 0.78]), c('mindfront_male_swimming_trunks_01', 'bottom', [0.85, 0.75, 0.58]),
      c('punkduck_running_shoes_01', 'shoes')], {'weight': 0.6, 'muscle': 0.45, 'height': 0.42}),
    ('mh_cf_tee_jeans', 'f', 'chinese', 'young', ['ped', 'student', 'tourist'], ('tee', 'denim'), 'o4saken_long01', 'black',
     [c('joepal_crude_t-shirt_female', 'top', [0.93, 0.9, 0.86], prt=pr('ring', [0.2, 0.35, 0.6], 0.16)), c('punkduck_female_tight_jeans', 'bottom'), c('punkduck_tennis_shoes', 'shoes')],
     {'weight': 0.45, 'height': 0.45}),
    ('mh_cm_office_shirt', 'm', 'chinese', 'adult', ['office', 'ped'], ('shirt', 'trousersDark'), 'short04', 'black',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.85, 0.9, 0.98]), c('mindfront_male_trousers_1', 'bottom', [0.25, 0.26, 0.3]),
      c('mindfront_shoes_oxford_male', 'shoes')], {'weight': 0.55, 'height': 0.5}),
    ('mh_cm_office_tie', 'm', 'chinese', 'adult', ['office'], ('shirtLight', 'trousersDark'), 'short01', 'black',
     [c('elvs_male_shirt_tie_tucked1', 'top', [0.95, 0.95, 0.95]), c('mindfront_male_trousers_2', 'bottom', [0.3, 0.3, 0.32]),
      c('mindfront_shoes_monk_strap_male', 'shoes')], {'weight': 0.5, 'height': 0.55, 'age': 0.58}),
    ('mh_cf_office', 'f', 'chinese', 'adult', ['office', 'ped'], ('blouse', 'trousersDark'), 'toigo_curled_under_bob_with_bangs', 'black',
     [c('punkduck_v_neck_top', 'top', [0.85, 0.82, 0.9]), c('mindfront_female_trousers_1', 'bottom', [0.35, 0.35, 0.38]), c('toigo_flats', 'shoes')],
     {'weight': 0.45, 'height': 0.48, 'age': 0.58}),
    ('mh_wm_tourist_check', 'm', 'white', 'elder', ['tourist', 'ped'], ('shirt', 'shorts'), 'short01', 'grey',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.92, 0.94, 0.98], checks([0.55, 0.62, 0.8])),
      c('mindfront_male_swimming_trunks_01', 'bottom', [0.35, 0.36, 0.42]), c('punkduck_comfortable_sneakers', 'shoes')],
     {'weight': 0.68, 'height': 0.42, 'age': 0.82}),
    ('mh_wf_tourist', 'f', 'white', 'adult', ['tourist'], ('shirt', 'denim'), 'ponytail01', 'brown',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.8, 0.85, 0.95], stripes([0.75, 0.8, 0.92], 40, 0.45)),
      c('elvs_jeans_straight_leg', 'bottom'), c('punkduck_tennis_shoes', 'shoes')], {'weight': 0.45, 'height': 0.42}),
    ('mh_wm_young_tank', 'm', 'white', 'young', ['tourist'], ('sport', 'shorts'), 'short03', 'brown',
     [c('elvs_male_athletic_tank1', 'top', [0.9, 0.9, 0.9]), c('mindfront_male_swimming_trunks_02', 'bottom', [0.6, 0.65, 0.7]),
      c('elvs_male_flip_flop_sandals1', 'shoes')], {'weight': 0.5, 'height': 0.48, 'muscle': 0.6}),
    ('mh_wm_polo_chinos', 'm', 'white', 'adult', ['tourist', 'office'], ('polo', 'chinos'), 'short04', 'darkbrown',
     [c('namuhekam_male_polo_shirt', 'top', [0.95, 0.95, 0.93]), c('elvs_male_trouser', 'bottom', [0.8, 0.72, 0.56]),
      c('punkduck_comfortable_sneakers', 'shoes')], {'weight': 0.62, 'height': 0.45}),
    ('mh_wf_elder', 'f', 'white', 'elder', ['tourist'], ('topLight', 'denim'), 'toigo_inverted_bob', 'grey',
     [c('toigo_basic_tucked_t-shirt', 'top', [0.92, 0.9, 0.86]), c('elvs_jeans_straight_leg', 'bottom'), c('punkduck_comfortable_sneakers', 'shoes')],
     {'weight': 0.55, 'height': 0.4}),
    ('mh_cf_auntie', 'f', 'chinese', 'elder', ['ped', 'auntie'], ('auntie', 'trousersDark'), 'toigo_curled_under_bob', 'saltpepper',
     [c('joepal_crude_t-shirt_female', 'top', [0.85, 0.6, 0.68], prt=pr('bands', [0.95, 0.92, 0.9], 0.24, 0.08)), c('toigo_wool_pants', 'bottom', [0.3, 0.3, 0.32]), c('toigo_flats', 'shoes')],
     {'weight': 0.62, 'height': 0.3}),
    ('mh_cf_auntie_check', 'f', 'chinese', 'elder', ['ped', 'auntie'], ('auntie', 'trousersDark'), 'toigo_inverted_bob', 'black',
     [c('joepal_crude_t-shirt_female', 'top', [0.9, 0.88, 0.85], checks([0.55, 0.6, 0.75], 20)),
      c('mindfront_female_trousers_1', 'bottom', [0.25, 0.25, 0.27]), c('elvs_flatshoe_plain1', 'shoes')], {'weight': 0.58, 'height': 0.28}),
    ('mh_cm_uncle_singlet', 'm', 'chinese', 'elder', ['ped'], ('topLight', 'shorts'), 'short03', 'grey',
     [c('elvs_male_tankshirt1', 'top', [0.95, 0.95, 0.93]), c('mindfront_male_swimming_trunks_02', 'bottom', [0.45, 0.42, 0.38]),
      c('elvs_male_flip_flop_sandals1', 'shoes')], {'weight': 0.5, 'height': 0.35, 'muscle': 0.35}),
    ('mh_cm_uncle_shirt', 'm', 'chinese', 'elder', ['ped'], ('shirt', 'chinos'), 'short01', 'saltpepper',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.85, 0.88, 0.9], stripes([0.7, 0.75, 0.82], 50, 0.4)),
      c('elvs_male_trouser', 'bottom', [0.5, 0.48, 0.44]), c('shoes02', 'shoes')], {'weight': 0.48, 'height': 0.38}),
    ('mh_cm_student', 'm', 'chinese', 'young', ['student', 'ped'], ('tee', 'shorts'), 'short04', 'black',
     [c('elvs_crude_t-shirt_male', 'top', [0.2, 0.2, 0.22], prt=pr('sun', [0.85, 0.45, 0.2])), c('mindfront_male_swimming_trunks_01', 'bottom', [0.7, 0.65, 0.55]),
      c('punkduck_running_shoes_01', 'shoes')], {'weight': 0.4, 'height': 0.52, 'muscle': 0.4}),
    ('mh_cf_student', 'f', 'chinese', 'young', ['student', 'ped'], ('tee', 'shorts'), 'long01', 'black',
     [c('punkduck_retro_top', 'top', [0.9, 0.85, 0.82], prt=pr('dots', [0.6, 0.25, 0.3], 0.16, 0.08)), c('punkduck_female_short_jeans', 'bottom'), c('punkduck_tennis_shoes', 'shoes')],
     {'weight': 0.4, 'height': 0.45}),
    ('mh_cf_sundress', 'f', 'chinese', 'young', ['ped', 'tourist'], ('blouse', None), 'toigo_blunt_bob', 'darkbrown',
     [c('toigo_camisole_dress_with_full_skirt', 'top', [0.95, 0.92, 0.85]), c('elvs_flatshoe_plain1', 'shoes')], {'weight': 0.42, 'height': 0.45}),
    ('mh_cm_child', 'm', 'chinese', 'child', ['child'], ('kidTop', 'shorts'), 'short02', 'black',
     [c('elvs_crude_t-shirt_male', 'top', [0.95, 0.95, 0.95], stripes([0.3, 0.45, 0.8], 30)), c('mindfront_male_swimming_trunks_01', 'bottom', [0.3, 0.33, 0.4]),
      c('punkduck_running_shoes_01', 'shoes')], {'weight': 0.45, 'height': 0.5}),
    ('mh_cf_child', 'f', 'chinese', 'child', ['child'], ('kidTop', None), 'ponytail01', 'black',
     [c('toigo_dress_with_tiered_skirt', 'top', [0.95, 0.75, 0.8]), c('toigo_ballet_flats', 'shoes')], {'weight': 0.45, 'height': 0.5}),
    ('mh_mm_tee_jeans', 'm', 'malay', 'young', ['ped', 'student'], ('tee', 'denim'), 'short02', 'black',
     [c('elvs_crude_t-shirt_male', 'top', [0.15, 0.15, 0.17], prt=pr('wave', [0.8, 0.8, 0.75])), c('punkduck_male_classic_jeans', 'bottom'), c('culturalibre_sneakers', 'shoes')],
     {'weight': 0.48, 'height': 0.5}),
    ('mh_mm_elder_check', 'm', 'malay', 'elder', ['ped'], ('shirt', 'trousersDark'), 'short03', 'grey',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.9, 0.88, 0.82], checks([0.6, 0.45, 0.35], 14)),
      c('mindfront_male_trousers_1', 'bottom', [0.3, 0.3, 0.3]), c('elvs_male_flip_flop_sandals1', 'shoes')], {'weight': 0.55, 'height': 0.4}),
    ('mh_mf_long_sleeve', 'f', 'malay', 'adult', ['ped', 'office'], ('kurung', 'skirt'), 'bob02', 'black',
     [c('janexx_old_female_sweater', 'top', [0.7, 0.85, 0.82]), c('toigo_long_full_skirt', 'bottom', [0.35, 0.38, 0.5]), c('toigo_ballet_flats', 'shoes')],
     {'weight': 0.55, 'height': 0.4}),
    ('mh_im_office', 'm', 'indian', 'adult', ['office', 'ped'], ('shirtLight', 'trousersDark'), 'short01', 'black',
     [c('elvs_male_shirt_untucked_bd1', 'top', [0.96, 0.96, 0.95]), c('elvs_male_trouser', 'bottom', [0.22, 0.23, 0.26]), c('shoes02', 'shoes')],
     {'weight': 0.58, 'height': 0.38}),
    ('mh_im_young', 'm', 'indian', 'young', ['ped', 'student'], ('tee', 'denim'), 'short04', 'black',
     [c('elvs_male_logo_tshirt1', 'top', [0.5, 0.55, 0.6]), c('punkduck_male_classic_jeans', 'bottom'), c('culturalibre_sneakers', 'shoes')],
     {'weight': 0.45, 'height': 0.42}),
    ('mh_if_dress', 'f', 'indian', 'young', ['ped'], ('blouse', None), 'braid01', 'black',
     [c('toigo_shift_dress', 'top', [0.8, 0.5, 0.4]), c('toigo_flats', 'shoes')], {'weight': 0.45, 'height': 0.42}),
    ('mh_ef_tank_shorts', 'f', 'eurasian', 'young', ['ped', 'tourist'], ('topLight', 'shorts'), 'o4saken_chinesebob01', 'darkbrown',
     [c('punkduck_spaghetti_strap_tank_top', 'top', [0.75, 0.85, 0.9]), c('punkduck_female_short_jeans', 'bottom'), c('elvs_flatshoe_plain1', 'shoes')],
     {'weight': 0.42, 'height': 0.55}),
]

for (name, sex, eth, age, roles, (top, bottom), hair, hc, clothes, ph) in P:
    phen = {'gender': 1.0 if sex == 'm' else 0.0, 'age': AGE[age], 'muscle': 0.45, 'weight': 0.5, 'height': 0.5,
            'proportions': 0.5, 'race': RACE[eth]}
    if sex == 'f':
        phen['cupsize'] = 0.45
    phen.update(ph)
    g = 'male' if sex == 'm' else 'female'
    r = {
        'name': name, 'sex': sex, 'eth': eth, 'age': age, 'roles': roles, 'phenotype': phen,
        'skin': f'{SKIN_AGE[age]}_{SKIN_KIND[eth]}_{g}/{SKIN_AGE[age]}_{SKIN_KIND[eth]}_{g}.mhmat',
        'eyebrows': 'eyebrow002/eyebrow002.mhclo' if sex == 'm' else 'eyebrow009/eyebrow009.mhclo',
        'eyelashes': 'eyelashes01/eyelashes01.mhclo' if sex == 'm' else 'eyelashes02/eyelashes02.mhclo',
        'hair': f'{hair}/{hair}.mhclo', 'hair_colour': HAIR[hc], 'top': top, 'bottom': bottom, 'clothes': clothes,
    }
    if eth in SKIN_TINT:
        r['skin_tint'] = SKIN_TINT[eth]
    p = os.path.join(HERE, 'recipes', name + '.json')
    old = json.load(open(p)) if os.path.exists(p) else None
    if old != r:  # untouched recipes keep their date, so build_all.py does not rebuild them
        json.dump(r, open(p, 'w'), indent=1)
print(len(P), 'recipes')
