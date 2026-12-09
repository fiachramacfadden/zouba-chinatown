// One Maxwell table, four stools and a full setting, for the render workshop
// (tools/workshop/entries/hawkerTable.ts): the same builders the hall uses, at each level of detail.
import * as THREE from 'three';
import { paintFoodAtlas, type DishKind } from '../hawkerArt';
import { MEALS, MX_STOOL_COLOURS, MX_TABLE_COLOURS, checkLayout, layoutTable, mxSeatPos, MX_TABLE_R, type Placed, type TableSpec } from './tableLayout';
import { farFurniture, farSetting, type FarMat } from './tableFar';
import { Scatter } from './scatter';
import { emitFurniture, emitSetting, makeTableKit } from './tableSet';
import { bakeFloorTiles } from './tableTex';

/**
 * The workshop's table: all four seats taken (three eating, one meal just finished). The dishes
 * and drinks are prescribed so every kind of object shows; where each thing goes is decided by
 * the game's own placement function, as for any table in the hall.
 */
export function workshopTableSpec(): { spec: TableSpec; items: Placed[] } {
  const want: NonNullable<TableSpec['seats'][number]['want']>[] = [
    { meal: 'fishball_mee', drink: 'glass', flavour: 'lime_juice', tray: true, drinkOnTray: true, chilli: true, tissue: true, buzzer: false, fill: 0.95 },
    { meal: 'chicken_rice', drink: 'can', tray: true, drinkOnTray: false, chilli: true, tissue: false, buzzer: true, fill: 0.9 },
    { meal: 'laksa', drink: 'kopi', tray: true, drinkOnTray: true, chilli: false, tissue: false, buzzer: false, fill: 0.8 },
    { meal: 'char_kway_teow', drink: 'glass', flavour: 'sugarcane', tray: false, tissue: true, buzzer: false, chilli: true, fill: 0.15 },
  ];
  for (let seed = 1; seed < 400; seed++) {
    const spec: TableSpec = {
      shape: { kind: 'round', r: MX_TABLE_R },
      seats: [0, 1, 2, 3].map((s) => ({ ...mxSeatPos(s), state: s === 3 ? 'left' : 'diner', want: want[s] })),
      seed,
    };
    const items = layoutTable(spec);
    const n = (k: string) => items.filter((i) => i.kind === k).length;
    if (n('tray') === 3 && n('glass') === 2 && n('can') === 1 && n('kopi') === 1 && n('tissue') >= 2 && n('buzzer') === 1 && n('chopsticks') >= 3 && n('spoon') >= 2 && n('saucer') >= 2 && n('usedTissue') >= 1) {
      if (checkLayout(spec.shape, items, spec.seats).length) throw new Error('workshop table fails the placement check');
      return { spec, items };
    }
  }
  throw new Error('no seed gives the full workshop setting');
}

function farTable(spec: TableSpec, items: Placed[]): THREE.Group {
  const g = new THREE.Group();
  const kinds = [...new Set<DishKind>(MEALS.map((m) => m.k))];
  const { tex, cols } = paintFoodAtlas(kinds, 128);
  const cellOf = new Map(kinds.map((k, i) => [k, i] as const));
  const foodDisc = (kind: string, r: number) => {
    const geo = new THREE.CircleGeometry(r, 10).rotateX(-Math.PI / 2);
    const i = cellOf.get(kind as DishKind) ?? 0;
    const c = i % cols, rw = Math.floor(i / cols);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let j = 0; j < pos.count; j++) uv.setXY(j, (c + 0.5 + (pos.getX(j) / r) * 0.49) / cols, 1 - (rw + 0.5 + (pos.getZ(j) / r) * 0.49) / cols);
    return geo;
  };
  const flat = (color: string, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  // the hall's own far materials (maxwellHall.ts, "Tables & stools")
  const mats: Record<FarMat, THREE.Material> = {
    top0: new THREE.MeshStandardMaterial({ color: MX_TABLE_COLOURS[0], roughness: 0.3, side: THREE.DoubleSide }),
    top1: new THREE.MeshStandardMaterial({ color: MX_TABLE_COLOURS[1], roughness: 0.3, side: THREE.DoubleSide }),
    black: flat('#1c1c1e', 0.5, 0.5), footing: flat('#8d8a84', 0.9), stool0: flat(MX_STOOL_COLOURS[0], 0.35), stool1: flat('#1f6fb5', 0.35), stool2: flat('#c8261e', 0.35),
    white: flat('#fbfbfb', 0.25), cream: flat('#f2ead6', 0.35), food: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }),
    tray0: flat('#4a3526'), tray1: flat('#7a5a3a'), tray2: flat('#8a8f96'), tray3: flat('#1f5fa8'), tray4: flat('#2e8b57'),
    kopi: flat('#4a2510', 0.2), teh: flat('#b98a5a', 0.4), sugarcane: flat('#c3cf6e', 0.2), bandung: flat('#f29ab6', 0.2), lime: flat('#b8dc5a', 0.2), barley: flat('#e2d6b2', 0.2),
    can0: flat('#c9202a', 0.3, 0.5), can1: flat('#e9b923', 0.3, 0.5), can2: flat('#1a8a4a', 0.3, 0.5), can3: flat('#2458b8', 0.3, 0.5),
    tissue0: flat('#ffffff', 0.8), tissue1: flat('#f8d7e3', 0.8), tissue2: flat('#d7ecf8', 0.8), cloth: flat('#e8d44a', 0.9), wood: flat('#c9a66b', 0.6),
  };
  const add = (mat: FarMat, geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const mesh = new THREE.Mesh(geo, mats[mat]);
    mesh.applyMatrix4(m);
    g.add(mesh);
  };
  const base = new THREE.Matrix4();
  farFurniture(add, base, 1);
  farSetting(add, base, spec, items, foodDisc);
  return g;
}

/** A 3 m square of the hall floor as the photographs show it: 30 cm ochre tiles with dark grout. */
function floorPatch(): THREE.Mesh {
  const t = bakeFloorTiles();
  for (const x of [t.map, t.normal, t.orm]) x.repeat.set(2.5, 2.5);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 })
  );
  m.position.y = 0.002;
  m.userData.noShadow = true;
  m.name = 'floorPatch';
  return m;
}

export function buildWorkshopTable(lod: number): THREE.Group {
  const { spec, items } = workshopTableSpec();
  const root = new THREE.Group();
  root.add(floorPatch());
  if (lod >= 2) {
    root.add(farTable(spec, items));
    return root;
  }
  const S = new Scatter();
  const K = makeTableKit((x) => x);
  const e = { tableColour: 1, stoolColour: 0, spin: 0.7 };
  const base = new THREE.Matrix4();
  emitFurniture(S, K, lod as 0 | 1, base, e);
  emitSetting(S, K, lod as 0 | 1, base, spec, items, e);
  S.build(root);
  return root;
}
