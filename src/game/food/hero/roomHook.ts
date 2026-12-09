import * as THREE from 'three';
import { setTableSettingBuilder, type TablePlace } from '../../../interiors/room/tableHook';
import { adoptWalkinLight } from '../../../interiors/walkinLight';
import { HERO_SHARED } from './heroMaterial';
import { heroFood, type KayaSetOpts } from './index';

// The hero food on a room's tables. With the switch on (?herofood=1) every place a room asks for
// through its table hook (interiors/room/tableHook.ts) is given the close-up set instead of the
// room's stand-in: the whole kaya toast set where a set is being eaten or has just arrived, a kopi
// or an iced kopi alone, a packet of tissues holding a seat. A place that has been eaten and left
// ('done') has no hero version yet and keeps the room's own.
//
// The settings are objects of their own inside the room's group, built by distance (far, near, and
// the full hero level for the one the camera settles on) and lit by the room's own lamps
// (walkinLight.ts adoptWalkinLight), with the table's bounce and contact shade from contact.ts.

/** the room's place frame (origin in front of the diner) to the setting's frame: the set's middle sits a little towards the wall */
const SHIFT = new THREE.Matrix4().makeTranslation(0.0, 0.0, -0.02);
/** albedo of a kopitiam table top, for the light it sends back up */
const TABLE_ALBEDO = 0.55;

function optsFor(place: TablePlace): KayaSetOpts | null {
  const seed = 5 + place.seed * 3;
  const iced = place.seed % 3 === 0;
  switch (place.kind) {
    case 'set': return { seed, midMeal: false, drink: iced ? 'iced' : 'cup', extras: { tissue: false, shells: false, receipt: place.seed % 2 === 0 }, order: 'A' + (20 + place.seed) };
    case 'eating': return { seed, midMeal: true, drink: iced ? 'iced' : place.seed % 2 ? 'cup' : 'glass', extras: { tissue: place.seed % 2 === 0, receipt: false } };
    case 'kopi': return { seed, drink: place.seed % 2 ? 'cup' : 'glass', parts: { toast: false, eggs: false }, extras: false };
    case 'iced': return { seed, drink: 'iced', parts: { toast: false, eggs: false }, extras: { shells: false, receipt: false, tissue: true, sugar: false } };
    case 'chope': return { seed, parts: { toast: false, eggs: false, drink: false }, extras: { shells: false, receipt: false, tissue: true, sugar: false }, steam: false };
    default: return null;
  }
}

let on = false;
/** Register the hero settings with the rooms' table hook (once; a no-op while the switch is off). */
export function registerHeroTables() {
  if (on || !heroFood.isEnabled()) return;
  on = true;
  setTableSettingBuilder((kit, place) => {
    const opts = optsFor(place);
    if (!opts) return false;
    // from the street (the room's level 2) a table shows nothing, as the room's own settings do
    if (kit.lod > 1) return true;
    const m = place.m.clone().multiply(SHIFT);
    const id = `${place.room}:${place.seed}`;
    kit.after((root) => {
      heroFood.placeIn(root, id, m, opts, (group) => {
        const amb = adoptWalkinLight(group, root);
        if (amb) HERO_SHARED.uTableBounce.value.set(amb[0], amb[1], amb[2]).multiplyScalar(1.6 * TABLE_ALBEDO);
        // the room's light comes from its ceiling lamps and, by day, from the well behind the tables
        HERO_SHARED.uKeyDir.value.set(0.15, 1, 0.25).normalize().transformDirection(root.matrixWorld);
      });
    });
    return true;
  });
}
