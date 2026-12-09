// The Maxwell table as the hall drew it on am-props (maxwellHall.ts, "Tables & stools"): the far
// stand-in the owner's screenshot shows. The placement and geometry lines are restated from that
// file unchanged (they were closures inside buildMaxwellHall and cannot be imported); only the
// table position (origin) and the four seat hashes (so that every seat is served) are fixed here.
import * as THREE from 'three';
import { paintFoodAtlas, rand, type DishKind } from '../../../src/game/hawkerArt';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function mat4(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}

export function buildBeforeTable(seatHash: number[]): THREE.Group {
  const root = new THREE.Group();
  const BL = { add: (mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) => { const mesh = new THREE.Mesh(geo.applyMatrix4(m), mat); root.add(mesh); } };
  const F = 0;
  const pm = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o });
  const tableMat = new THREE.MeshStandardMaterial({ color: '#c8612c', roughness: 0.3, side: THREE.DoubleSide });
  const stoolYellow = new THREE.MeshStandardMaterial({ color: '#e9b923', roughness: 0.35 });
  const blackIron = new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.5, metalness: 0.5 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.25 });
  const trayMat = new THREE.MeshStandardMaterial({ color: '#1f5fa8', roughness: 0.5 });
  const stainless = pm('#eef1f4', { metalness: 0.72, roughness: 0.3 });
  const M = { alu: pm('#c9cdd2', { metalness: 0.8, roughness: 0.3 }), coconut: pm('#7fae5a') };
  const canCols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#ffffff'].map((c) => pm(c, { metalness: 0.5, roughness: 0.3 }));

  const MEALS: { k: DishKind; v: 'plate' | 'bowl' | 'mound'; w: number; halal?: boolean; chop?: boolean; curry?: boolean }[] = [
    { k: 'chicken_rice', v: 'plate', w: 9 }, { k: 'char_kway_teow', v: 'plate', w: 5, chop: true }, { k: 'wanton_mee', v: 'plate', w: 4, chop: true },
    { k: 'fishball_mee', v: 'plate', w: 3, chop: true }, { k: 'laksa', v: 'bowl', w: 5 }, { k: 'fish_soup', v: 'bowl', w: 4 },
    { k: 'prawn_mee', v: 'bowl', w: 3, chop: true }, { k: 'economic_rice', v: 'plate', w: 5 }, { k: 'hokkien_mee', v: 'plate', w: 3 },
    { k: 'carrot_cake_black', v: 'plate', w: 2 }, { k: 'roast_meat_rice', v: 'plate', w: 3 }, { k: 'porridge', v: 'bowl', w: 3 },
    { k: 'bak_chor_mee', v: 'plate', w: 2, chop: true }, { k: 'popiah', v: 'plate', w: 2 }, { k: 'yong_tau_foo', v: 'bowl', w: 2, chop: true },
    { k: 'nasi_lemak', v: 'plate', w: 6, halal: true }, { k: 'mee_rebus', v: 'bowl', w: 3, halal: true }, { k: 'mee_soto', v: 'bowl', w: 3, halal: true },
    { k: 'nasi_padang', v: 'plate', w: 3, halal: true }, { k: 'satay', v: 'plate', w: 3, halal: true }, { k: 'mee_goreng', v: 'plate', w: 2, halal: true },
    { k: 'prata', v: 'plate', w: 5, halal: true, curry: true }, { k: 'thosai', v: 'plate', w: 2, curry: true }, { k: 'biryani', v: 'plate', w: 3, halal: true },
    { k: 'chicken_chop', v: 'plate', w: 3 }, { k: 'fish_chips', v: 'plate', w: 1 }, { k: 'ice_kachang', v: 'mound', w: 3 },
    { k: 'chendol', v: 'bowl', w: 2 }, { k: 'tau_suan', v: 'bowl', w: 1 }, { k: 'kaya_toast', v: 'plate', w: 1 },
  ];
  const DRINKS: { k: DishKind; w: number }[] = [
    { k: 'kopi', w: 28 }, { k: 'teh_tarik', w: 16 }, { k: 'sugarcane', w: 12 }, { k: 'bandung', w: 8 }, { k: 'lime_juice', w: 8 },
    { k: 'barley', w: 6 }, { k: 'coconut', w: 6 }, { k: 'cans', w: 10 },
  ];
  const atlasKinds = [...new Set<DishKind>(MEALS.map((m) => m.k))];
  const { tex: atlasTex, cols: atlasCols } = paintFoodAtlas(atlasKinds, 128);
  const atlasMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.45 });
  const cellOf = new Map(atlasKinds.map((k, i) => [k, i] as const));
  const atlasUV = (geo: THREE.BufferGeometry, kind: DishKind, r: number) => {
    const i = cellOf.get(kind) ?? 0;
    const c = i % atlasCols;
    const rw = Math.floor(i / atlasCols);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const k = 0.49;
    for (let j = 0; j < pos.count; j++) uv.setXY(j, (c + 0.5 + (pos.getX(j) / r) * k) / atlasCols, 1 - (rw + 0.5 + (pos.getZ(j) / r) * k) / atlasCols);
    return geo;
  };
  const foodDisc = (kind: DishKind, r: number) => atlasUV(new THREE.CircleGeometry(r, 22).rotateX(-Math.PI / 2), kind, r);
  const pick = <T extends { w: number }>(arr: T[], h: number): T => {
    const tot = arr.reduce((s, a) => s + a.w, 0);
    let x = h * tot;
    for (const a of arr) if ((x -= a.w) <= 0) return a;
    return arr[arr.length - 1];
  };
  const bowlGeo = () =>
    new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.045, 0), new THREE.Vector2(0.05, 0.008), new THREE.Vector2(0.082, 0.035), new THREE.Vector2(0.1, 0.07), new THREE.Vector2(0.097, 0.072)], 18);
  const plateMats = [plateMat, new THREE.MeshStandardMaterial({ color: '#f3efe4', roughness: 0.3 })];
  const bowlMats = [plateMat, new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: 0.35 }), new THREE.MeshStandardMaterial({ color: '#e9eef2', roughness: 0.3 })];
  const trayMats = {
    halal: new THREE.MeshStandardMaterial({ color: '#2e8b57', roughness: 0.5 }),
    other: [trayMat, new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.5 })],
  };
  const drinkMat: Partial<Record<DishKind, THREE.MeshStandardMaterial>> = {
    kopi: new THREE.MeshStandardMaterial({ color: '#4a2510', roughness: 0.15 }),
    teh_tarik: new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.4 }),
    sugarcane: new THREE.MeshStandardMaterial({ color: '#c3cf6e', roughness: 0.15, transparent: true, opacity: 0.92 }),
    bandung: new THREE.MeshStandardMaterial({ color: '#f29ab6', roughness: 0.2 }),
    lime_juice: new THREE.MeshStandardMaterial({ color: '#b8dc5a', roughness: 0.15, transparent: true, opacity: 0.9 }),
    barley: new THREE.MeshStandardMaterial({ color: '#e2d6b2', roughness: 0.2, transparent: true, opacity: 0.92 }),
  };
  const glassCup = new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false });
  const strawMats = [new THREE.MeshStandardMaterial({ color: '#e8413a' }), new THREE.MeshStandardMaterial({ color: '#2a8ad8' }), new THREE.MeshStandardMaterial({ color: '#f2c12e' })];
  const cutlery = new THREE.MeshStandardMaterial({ color: '#d5d9de', metalness: 0.85, roughness: 0.25 });
  const chopMat = new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 0.6 });
  const tissueMats = ['#ffffff', '#f8d7e3', '#d7ecf8', '#fff1c4'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const T = F + 0.7625;

  const placeMeal = (x: number, z: number, face: number, hseed: number) => {
    const r = rand(Math.floor(hseed * 1e6) + 11);
    const meal = pick(MEALS, r());
    const spin = r() * Math.PI * 2;
    let y = T;
    if (r() < 0.55) {
      const tm = meal.halal ? trayMats.halal : trayMats.other[Math.floor(r() * 3)];
      BL.add(tm, new THREE.BoxGeometry(0.4, 0.018, 0.3), mat4(x, T + 0.009, z, 0, face, 0));
      BL.add(tm, new THREE.BoxGeometry(0.4, 0.03, 0.012), mat4(x + Math.sin(face) * 0.0, T + 0.02, z, 0, face, 0).multiply(mat4(0, 0, 0.144)));
      BL.add(tm, new THREE.BoxGeometry(0.4, 0.03, 0.012), mat4(x, T + 0.02, z, 0, face, 0).multiply(mat4(0, 0, -0.144)));
      y += 0.018;
    }
    if (meal.v === 'plate') {
      BL.add(plateMats[Math.floor(r() * 2)], new THREE.CylinderGeometry(0.125, 0.1, 0.022, 22), mat4(x, y + 0.011, z));
      BL.add(atlasMat, foodDisc(meal.k, 0.125), mat4(x, y + 0.0225, z, 0, spin, 0));
      const side = mat4(x, y + 0.026, z, 0, face, 0);
      if (meal.chop) {
        for (const o of [-0.012, 0.012]) BL.add(chopMat, new THREE.CylinderGeometry(0.004, 0.003, 0.23, 4), side.clone().multiply(mat4(0.15 + o, 0, 0, Math.PI / 2, 0, 0)));
      } else {
        BL.add(cutlery, new THREE.BoxGeometry(0.018, 0.004, 0.17), side.clone().multiply(mat4(0.04, 0, 0.02, 0, 0.2, 0)));
        BL.add(cutlery, new THREE.BoxGeometry(0.016, 0.004, 0.16), side.clone().multiply(mat4(-0.04, 0, 0.02, 0, -0.2, 0)));
      }
    } else {
      BL.add(bowlMats[Math.floor(r() * 3)], bowlGeo(), mat4(x, y, z));
      BL.add(atlasMat, foodDisc(meal.k, 0.094), mat4(x, y + 0.066, z, 0, spin, 0));
      if (meal.v === 'mound') {
        const heap = new THREE.SphereGeometry(0.088, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        heap.scale(1, 1.15, 1);
        BL.add(atlasMat, atlasUV(heap, meal.k, 0.088), mat4(x, y + 0.066, z, 0, spin, 0));
      }
      BL.add(meal.halal || meal.k === 'ice_kachang' ? cutlery : plateMat, new THREE.BoxGeometry(0.03, 0.012, 0.12), mat4(x, y + 0.075, z, 0, face + 0.5, 0).multiply(mat4(0.04, 0.0, 0.03, -0.3, 0, 0)));
      if (meal.chop) for (const o of [-0.012, 0.012]) BL.add(chopMat, new THREE.CylinderGeometry(0.004, 0.003, 0.23, 4), mat4(x, y + 0.08, z, 0, face, 0).multiply(mat4(o, 0, 0, Math.PI / 2, 0, 0)));
    }
    if (meal.curry) {
      const cx = x + Math.cos(face) * 0.17;
      const cz = z - Math.sin(face) * 0.17;
      const bg = bowlGeo().scale(0.5, 0.6, 0.5);
      BL.add(stainless, bg, mat4(cx, y, cz));
      BL.add(atlasMat, foodDisc('curry_noodle', 0.047), mat4(cx, y + 0.042, cz));
    }
  };
  const placeDrink = (x: number, z: number, hseed: number) => {
    const r = rand(Math.floor(hseed * 1e6) + 29);
    const d = pick(DRINKS, r());
    const y = T;
    if (d.k === 'kopi' || (d.k === 'teh_tarik' && r() < 0.6)) {
      BL.add(plateMat, new THREE.CylinderGeometry(0.065, 0.058, 0.01, 18), mat4(x, y + 0.005, z));
      BL.add(plateMat, new THREE.CylinderGeometry(0.043, 0.034, 0.068, 16), mat4(x, y + 0.044, z));
      BL.add(drinkMat[d.k]!, new THREE.CircleGeometry(0.039, 16).rotateX(-Math.PI / 2), mat4(x, y + 0.074, z));
      BL.add(plateMat, new THREE.TorusGeometry(0.018, 0.005, 5, 10), mat4(x + 0.048, y + 0.048, z));
      BL.add(cutlery, new THREE.BoxGeometry(0.009, 0.003, 0.08), mat4(x - 0.02, y + 0.012, z + 0.045, 0, 0.9, 0));
    } else if (d.k === 'coconut') {
      const co = new THREE.SphereGeometry(0.075, 12, 10);
      co.scale(1, 1.1, 1);
      BL.add(M.coconut, co, mat4(x, y + 0.08, z));
      BL.add(plateMat, new THREE.CircleGeometry(0.03, 12).rotateX(-Math.PI / 2), mat4(x, y + 0.163, z));
      BL.add(strawMats[0], new THREE.CylinderGeometry(0.004, 0.004, 0.18, 5), mat4(x + 0.02, y + 0.2, z, 0, 0, -0.3));
    } else if (d.k === 'cans') {
      BL.add(canCols[Math.floor(r() * canCols.length)], new THREE.CylinderGeometry(0.033, 0.033, 0.12, 14), mat4(x, y + 0.06, z));
      BL.add(M.alu, new THREE.CylinderGeometry(0.03, 0.033, 0.006, 14), mat4(x, y + 0.123, z));
    } else {
      BL.add(drinkMat[d.k]!, new THREE.CylinderGeometry(0.033, 0.028, 0.11, 14), mat4(x, y + 0.057, z));
      BL.add(glassCup, new THREE.CylinderGeometry(0.038, 0.032, 0.13, 14, 1, true), mat4(x, y + 0.065, z));
      BL.add(strawMats[Math.floor(r() * 3)], new THREE.CylinderGeometry(0.004, 0.004, 0.19, 5), mat4(x + 0.012, y + 0.15, z, 0, 0, -0.18));
    }
  };

  const tx = 0, tz = 0;
  BL.add(tableMat, new THREE.CylinderGeometry(0.47, 0.47, 0.04, 24), mat4(tx, F + 0.745, tz));
  BL.add(tableMat, new THREE.CylinderGeometry(0.485, 0.485, 0.035, 24, 1, true), mat4(tx, F + 0.745, tz));
  BL.add(blackIron, new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), mat4(tx, F + 0.37, tz));
  BL.add(blackIron, new THREE.BoxGeometry(0.9, 0.04, 0.07), mat4(tx, F + 0.02, tz, 0, Math.PI / 4, 0));
  BL.add(blackIron, new THREE.BoxGeometry(0.9, 0.04, 0.07), mat4(tx, F + 0.02, tz, 0, -Math.PI / 4, 0));
  for (let s = 0; s < 4; s++) {
    const a = Math.PI / 4 + (s * Math.PI) / 2;
    const sx = Math.cos(a) * 0.86;
    const sz = Math.sin(a) * 0.86;
    BL.add(stoolYellow, new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18), mat4(tx + sx, F + 0.46, tz + sz));
    BL.add(blackIron, new THREE.CylinderGeometry(0.035, 0.035, 0.46, 6), mat4(tx + sx, F + 0.23, tz + sz));
    const h = seatHash[s];
    const face = Math.atan2(-sx, -sz) + Math.PI / 2;
    if (h < 0.36) {
      const px = tx + sx * 0.45;
      const pz = tz + sz * 0.45;
      placeMeal(px, pz, face, h);
      const hd = (h * 7.31) % 1;
      if (hd < 0.75) {
        const rx = Math.cos(a + Math.PI / 2) * 0.22;
        const rz = Math.sin(a + Math.PI / 2) * 0.22;
        placeDrink(tx + sx * 0.5 + rx, tz + sz * 0.5 + rz, hd);
      }
    } else if (h > 0.36 && h < 0.5) {
      const onStool = h < 0.4;
      const cx = onStool ? tx + sx : tx + sx * 0.55;
      const cz = onStool ? tz + sz : tz + sz * 0.55;
      BL.add(tissueMats[Math.floor(h * 400) % tissueMats.length], new THREE.BoxGeometry(0.1, 0.028, 0.072), mat4(cx, onStool ? F + 0.504 : T + 0.014, cz, 0, h * 20, 0));
    }
  }
  return root;
}
