// In-page probe for tools/gates/tpose.mjs: finds people drawn without their animation.
// window.__tposeAudit(maxDist) lists every visible skinned body within maxDist metres of the camera (the
// player included) with:
//   ang    each upper arm's angle below horizontal (degrees, 0 = straight out to the side as in a T-pose);
//   rest   the arm bones (upper arm and forearm, both sides) whose local rotation is still the bind pose
//          (read from the skeleton's inverse bind matrices): a body nothing animates;
//   flag   'arms' if an upper arm is within 40 degrees of horizontal and held out to the side (along the shoulder
//          line, not forward as on a steering wheel), 'rest' if all four arm bones are at rest.
// A person reaching up for a moment can raise an arm: the gate only fails someone flagged for over a second.
(() => {
  const ARM = /^(LeftArm|RightArm|LeftForeArm|RightForeArm|Bip01 L UpperArm|Bip01 R UpperArm|Bip01 L Forearm|Bip01 R Forearm|mixamorig:LeftArm|mixamorig:RightArm|mixamorig:LeftForeArm|mixamorig:RightForeArm|upperarm_l|upperarm_r|lowerarm_l|lowerarm_r)$/;
  const UPPER = /^(LeftArm|RightArm|Bip01 L UpperArm|Bip01 R UpperArm|mixamorig:LeftArm|mixamorig:RightArm|upperarm_l|upperarm_r)$/;
  const ARM_DEG = 40;
  const REST_DEG = 1.5;
  let T = null;
  const tools = (z) => {
    if (T) return T;
    const V = z.camera.position.constructor, M = z.camera.matrixWorld.constructor, Q = z.camera.quaternion.constructor;
    T = { V, M, Q, a: new V(), c: new V(), p: new V(), s: new V(), m: new M(), m2: new M(), q: new Q(), q2: new Q() };
    return T;
  };
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  // bind-pose local rotation of bone i: inverse(bindWorld(parent)) * bindWorld(i) = boneInverse(parent) * inverse(boneInverse(i))
  const restQuat = (sk, i, t) => {
    const b = sk.bones[i];
    const pi = b.parent && b.parent.isBone ? sk.bones.indexOf(b.parent) : -1;
    if (pi < 0) return null;
    const cache = (sk.userData = sk.userData || {}).zbRestQ || (sk.userData.zbRestQ = {});
    if (cache[i]) return cache[i];
    t.m.copy(sk.boneInverses[i]).invert();
    t.m2.copy(sk.boneInverses[pi]).multiply(t.m);
    const q = new t.Q();
    t.m2.decompose(t.p, q, t.s);
    return (cache[i] = q);
  };
  window.__tposeAudit = (maxDist = 30) => {
    const z = window.__zb;
    if (!z || !z.scene || !z.camera) return { people: [], err: 'no engine' };
    const t = tools(z);
    const cam = z.camera.position;
    const out = [], seen = new Set();
    const player = z.playerRoot;
    z.scene.traverse((m) => {
      if (!m.isSkinnedMesh || !m.visible || !shown(m)) return;
      const sk = m.skeleton;
      // one entry a body: a person's meshes have skeletons of their own over the same bones
      if (!sk || !sk.bones.length || seen.has(sk.bones[0])) return;
      seen.add(sk.bones[0]);
      let root = m;
      while (root.parent && root.parent !== z.scene) root = root.parent;
      root.getWorldPosition(t.p);
      const d = t.p.distanceTo(cam);
      if (d > maxDist) return;
      const ang = [], rest = [], up = [];
      let arms = 0;
      sk.bones.forEach((b, i) => {
        if (!b || !ARM.test(b.name)) return;
        arms++;
        const rq = restQuat(sk, i, t);
        if (rq) {
          const dot = Math.min(1, Math.abs(rq.x * b.quaternion.x + rq.y * b.quaternion.y + rq.z * b.quaternion.z + rq.w * b.quaternion.w));
          if ((2 * Math.acos(dot) * 180) / Math.PI < REST_DEG) rest.push(b.name);
        }
        if (UPPER.test(b.name)) {
          const child = b.children.find((x) => x.isBone);
          if (!child) return;
          b.updateWorldMatrix(true, true);
          t.a.setFromMatrixPosition(b.matrixWorld);
          t.c.setFromMatrixPosition(child.matrixWorld).sub(t.a);
          const len = t.c.length();
          if (len < 1e-4) return;
          ang.push(Math.round((Math.asin(Math.min(1, Math.abs(t.c.y) / len)) * 180) / Math.PI));
          up.push({ at: t.a.clone(), dir: t.c.clone().divideScalar(len) });
        }
      });
      // An arm held out to the side lies along the shoulder line (one upper arm to the other); a driver's arms
      // reach forward to the wheel, near horizontal too, and are not a T-pose.
      const side = up.length === 2 ? (() => {
        const lat = up[0].at.clone().sub(up[1].at);
        const l = lat.length();
        return l < 1e-4 ? [1, 1] : up.map((u) => Math.abs(u.dir.dot(lat) / l));
      })() : up.map(() => 1);
      const out40 = ang.some((a, k) => a < ARM_DEG && side[k] > 0.7);
      if (!arms) return;
      const isPlayer = player && (root === player || (() => { for (let q = m; q; q = q.parent) if (q === player) return true; return false; })());
      const flag = out40 ? 'arms' : arms >= 4 && rest.length >= 4 ? 'rest' : '';
      // where on screen (chest height), for the gate's close-up
      t.c.copy(t.p); t.c.y += 1.1;
      t.c.project(z.camera);
      const scr = t.c.z < 1 && Math.abs(t.c.x) < 1 && Math.abs(t.c.y) < 1 ? [Math.round(((t.c.x + 1) / 2) * innerWidth), Math.round(((1 - t.c.y) / 2) * innerHeight)] : null;
      out.push({ scr, id: sk.bones[0].uuid.slice(0, 8), name: root.name || m.name || root.type, d: Math.round(d * 10) / 10, ang, side: side.map((v) => Math.round(v * 100) / 100), rest: rest.length, flag, player: !!isPlayer, at: [Math.round(t.p.x), Math.round(t.p.z)] });
    });
    return { people: out };
  };
})();
