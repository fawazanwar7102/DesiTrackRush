/*
 * ModelCharacterLoader: runs real Mixamo FBX characters through the same runner interface as the
 * procedural models. Drop  models/<id>/<id>_run.fbx  (plus _idle, _jump, _roll and _tex.jpg) for any
 * character id in characters.js and that character uses it automatically. Characters without FBX
 * files keep the procedural runner.
 *
 * Needs three.min.js r128, fflate.min.js and FBXLoader.js loaded first.
 */
(function () {
  'use strict';
  const T = THREE;
  const TARGET_HEIGHT = 2.3;      // runner height in game units
  const FADE = 0.15;              // animation cross-fade (seconds)
  const MAX_VERTS = 150000;       // heavier skins are simplified when loaded
  const LITE_VERTS = 28000;       // target for simplified skins
  const AXIS_Y = new T.Vector3(0, 1, 0);
  const TWIST_SIGN = 1;           // which way the head turns over the shoulder
  const TWIST = [['Spine1', 0.3], ['Spine2', 0.4], ['Neck', 0.6], ['Head', 0.9]];
  const sources = {};
  const failed = {};              // ids whose files are missing: never retried
  const pending = {};             // id -> Promise while a character is loading
  const used = {};                // id -> last time it was needed (for eviction)
  const MAX_KEPT = 3;             // characters kept in memory besides the ones in use
  // Skins light enough to run as one of the four chasing creators. Heavier ones (Carry) chase procedurally.
  const CHASER_OK = { biceps: 1, samay: 1, dhruv: 1, gaitonde: 1 };
  const QH = new T.Quaternion(), QR = new T.Quaternion();
  const TILT = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.3);

  /* ---------------- simplification (vertex clustering) ---------------- */
  function simplify(geo, target) {
    const pos = geo.attributes.position, n = pos.count;
    const skinIdx = geo.attributes.skinIndex, skinW = geo.attributes.skinWeight, uv = geo.attributes.uv;
    const index = geo.index ? geo.index.array : null;
    geo.computeBoundingBox();
    const bb = geo.boundingBox, size = bb.getSize(new T.Vector3());
    const p = pos.array;
    const keys = new Float64Array(n);
    const assign = (cell) => {
      const map = new Map();
      const nx = Math.ceil(size.x / cell) + 2, ny = Math.ceil(size.y / cell) + 2;
      for (let i = 0; i < n; i++) {
        const ix = Math.floor((p[i * 3] - bb.min.x) / cell), iy = Math.floor((p[i * 3 + 1] - bb.min.y) / cell),
          iz = Math.floor((p[i * 3 + 2] - bb.min.z) / cell);
        keys[i] = ix + nx * (iy + ny * iz);
        if (!map.has(keys[i])) map.set(keys[i], map.size);
      }
      return map;
    };
    let cell = Math.max(size.x, size.y, size.z) / 80, map = assign(cell);
    for (let pass = 0; pass < 4 && (map.size > target * 1.15 || map.size < target * 0.6); pass++) {
      cell *= Math.sqrt(map.size / target);
      map = assign(cell);
    }
    const count = map.size, cid = new Int32Array(n);
    const sums = new Float64Array(count * 3), seen = new Int32Array(count), first = new Int32Array(count);
    for (let i = 0; i < n; i++) {
      const c = map.get(keys[i]);
      cid[i] = c;
      if (!seen[c]++) first[c] = i;
      sums[c * 3] += p[i * 3]; sums[c * 3 + 1] += p[i * 3 + 1]; sums[c * 3 + 2] += p[i * 3 + 2];
    }
    const out = new T.BufferGeometry();
    const op = new Float32Array(count * 3), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4);
    const ouv = uv ? new Float32Array(count * 2) : null;
    for (let c = 0; c < count; c++) {
      op[c * 3] = sums[c * 3] / seen[c]; op[c * 3 + 1] = sums[c * 3 + 1] / seen[c]; op[c * 3 + 2] = sums[c * 3 + 2] / seen[c];
      const f = first[c];
      for (let k = 0; k < 4; k++) {
        if (skinIdx) { si[c * 4 + k] = skinIdx.array[f * 4 + k]; sw[c * 4 + k] = skinW.array[f * 4 + k]; }
      }
      if (ouv) { ouv[c * 2] = uv.array[f * 2]; ouv[c * 2 + 1] = uv.array[f * 2 + 1]; }
    }
    const tris = index ? index.length / 3 : n / 3, seenTri = new Set(), list = [];
    for (let t = 0; t < tris; t++) {
      const a = cid[index ? index[t * 3] : t * 3], b = cid[index ? index[t * 3 + 1] : t * 3 + 1], c = cid[index ? index[t * 3 + 2] : t * 3 + 2];
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
      const key = (lo * count + mid) * count + hi;
      if (seenTri.has(key)) continue;
      seenTri.add(key);
      list.push(a, b, c);
    }
    out.setAttribute('position', new T.BufferAttribute(op, 3));
    if (skinIdx) {
      out.setAttribute('skinIndex', new T.BufferAttribute(si, 4));
      out.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    }
    if (ouv) out.setAttribute('uv', new T.BufferAttribute(ouv, 2));
    out.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(list) : new Uint32Array(list), 1));
    out.computeVertexNormals();
    return out;
  }

  /* ---------------- compact "lite" files ---------------- */
  const b64 = (arr) => {
    const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = (str, Type) => {
    const s = atob(str), u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return new Type(u8.buffer);
  };
  const round = (a) => Array.from(a, (v) => Math.round(v * 1e6) / 1e6);

  /** Serialises a skinned group plus its run clip (used once, offline, to make <id>_run_lite.json). */
  function exportLite(group, clip) {
    const nodes = [], ids = new Map();
    group.updateMatrixWorld(true);
    group.traverse((o) => { ids.set(o, nodes.length); nodes.push(o); });
    const mesh = nodes.find((o) => o.isSkinnedMesh);
    const g = mesh.geometry;
    const sk = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array;
    const sw8 = new Uint8Array(sw.length);
    for (let i = 0; i < sw.length; i++) sw8[i] = Math.round(sw[i] * 255);
    return {
      version: 1,
      nodes: nodes.map((o) => ({
        n: o.name, t: o.isSkinnedMesh ? 'M' : o.isBone ? 'B' : 'G',
        p: o.parent && ids.has(o.parent) ? ids.get(o.parent) : -1, m: round(o.matrix.elements)
      })),
      mesh: ids.get(mesh),
      bones: mesh.skeleton.bones.map((b) => ids.get(b)),
      inverses: round(Array.prototype.concat.apply([], mesh.skeleton.boneInverses.map((m) => Array.from(m.elements)))),
      bind: round(mesh.bindMatrix.elements),
      position: b64(new Float32Array(g.attributes.position.array)),
      skinIndex: b64(new Uint8Array(sk)),
      skinWeight: b64(sw8),
      index: b64(g.index.array),
      index32: g.index.array instanceof Uint32Array,
      clip: T.AnimationClip.toJSON(clip)
    };
  }

  function fromLite(j) {
    const made = j.nodes.map((d) => {
      const o = d.t === 'B' ? new T.Bone() : d.t === 'M' ? new T.Group() : new T.Group();
      o.name = d.n;
      o.matrix.fromArray(d.m);
      o.matrix.decompose(o.position, o.quaternion, o.scale);
      return o;
    });
    j.nodes.forEach((d, i) => { if (d.p >= 0) made[d.p].add(made[i]); });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(unb64(j.position, Float32Array), 3));
    geo.setAttribute('skinIndex', new T.BufferAttribute(Uint16Array.from(unb64(j.skinIndex, Uint8Array)), 4));
    geo.setAttribute('skinWeight', new T.BufferAttribute(Float32Array.from(unb64(j.skinWeight, Uint8Array), (v) => v / 255), 4));
    geo.setIndex(new T.BufferAttribute(unb64(j.index, j.index32 ? Uint32Array : Uint16Array), 1));
    geo.computeVertexNormals();
    const mesh = new T.SkinnedMesh(geo, new T.MeshPhongMaterial({ skinning: true }));
    const slot = made[j.mesh];
    mesh.name = slot.name;
    mesh.matrix.copy(slot.matrix);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    if (slot.parent) { slot.parent.add(mesh); slot.parent.remove(slot); } else throw new Error('lite mesh has no parent');
    const bones = j.bones.map((i) => made[i]);
    const inv = bones.map((b, i) => new T.Matrix4().fromArray(j.inverses, i * 16));
    mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(bones, inv), new T.Matrix4().fromArray(j.bind));
    const root = made.find((o, i) => j.nodes[i].p < 0) || made[0];
    return { group: root, clip: T.AnimationClip.parse(j.clip) };
  }

  /* ---------------- materials ---------------- */
  const hexRgb = (n) => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];

  /** Outfit palettes for the untextured fallback. Dhruv's is fixed; the rest come from characters.js. */
  function paletteFor(def) {
    if (def.id === 'dhruv') {
      return { hair: 0x3b2618, skin: 0xf0be96, shirt: 0x1a2f63, pants: 0x2c5ea8, shoes: 0xe8eef7, bare: true };
    }
    const m = def.model;
    return { hair: m.hairColor, skin: m.skin, shirt: m.topColor, pants: m.pants, shoes: m.shoes, bare: m.top === 'tee' || m.top === 'uniform' };
  }

  function paintVertices(mesh, def) {
    const g = mesh.geometry, p = g.attributes.position, n = p.count;
    let top = mesh;
    while (top.parent) top = top.parent;
    top.updateMatrixWorld(true);
    const v = new T.Vector3(), w = new Float32Array(n * 3);
    const box = new T.Box3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; box.expandByPoint(v); }
    const H = box.max.y - box.min.y, cx = (box.max.x + box.min.x) / 2, cz = (box.max.z + box.min.z) / 2;
    const pal = paletteFor(def), col = new Float32Array(n * 3);
    const tw = 0.17 * H, sleeve = pal.bare ? 0.17 * H : 0.36 * H;
    const set = (i, hex) => { const c = hexRgb(hex); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; };
    for (let i = 0; i < n; i++) {
      const y = (w[i * 3 + 1] - box.min.y) / H, x = Math.abs(w[i * 3] - cx), front = w[i * 3 + 2] - cz > 0;
      if (y > 0.905 || (y > 0.87 && !front)) set(i, pal.hair);
      else if (y > 0.83 || (y > 0.74 && x < 0.075 * H)) set(i, pal.skin);
      else if (y > 0.46 || (y > 0.36 && x > tw)) {
        if (x <= tw) set(i, pal.shirt);
        else set(i, Math.hypot(x - tw, y * H - 0.74 * H) < sleeve ? pal.shirt : pal.skin);
      } else if (y > 0.09) set(i, pal.pants);
      else set(i, pal.shoes);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
  }

  const loadTexture = (url) => new Promise((ok, no) => new T.TextureLoader().load(url, ok, undefined, no));

  /* ---------------- loading ---------------- */
  const loadFbx = (url) => new Promise((ok, no) => new T.FBXLoader().load(url, ok, undefined, no));

  function stripRootMotion(clip) {
    clip.tracks.forEach((t) => {
      if (/Hips\.position$/.test(t.name)) {
        const v = t.values;
        for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
      }
    });
    return clip;
  }

  function measure(group, mesh, clip) {
    const mixer = new T.AnimationMixer(group);
    const a = mixer.clipAction(clip);
    a.play();
    mixer.setTime(0.12);
    group.updateMatrixWorld(true);
    mesh.skeleton.update();
    const pos = mesh.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000));
    const v = new T.Vector3();
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pos.count; i += step) {
      mesh.boneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      lo = Math.min(lo, v.y);
      hi = Math.max(hi, v.y);
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(group);
    return { lo, hi };
  }

  async function loadOne(def) {
    const id = def.id, base = `models/${id}/${id}_`;
    let group, run, lite = false;
    try {
      const res = await fetch(base + 'run_lite.json');
      if (!res.ok) throw new Error('no lite file');
      ({ group, clip: run } = fromLite(await res.json()));
      lite = true;
    } catch (e) {
      group = await loadFbx(base + 'run.fbx');
      run = group.animations[0];
    }
    if (!run) throw new Error('run clip missing');
    let mesh = null;
    group.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) throw new Error('no skinned mesh');

    // Textured skins keep their UV islands intact; only untextured heavy skins are decimated.
    const verts = mesh.geometry.attributes.position.count;
    if (!lite && !mesh.geometry.attributes.uv && verts > MAX_VERTS) mesh.geometry = simplify(mesh.geometry, LITE_VERTS);

    // Texture if present, otherwise a painted outfit from vertex heights.
    let map = null;
    for (const ext of ['jpg', 'png']) {
      try { map = await loadTexture(`${base}tex.${ext}`); break; } catch (e) { /* try next */ }
    }
    let material;
    if (map && mesh.geometry.attributes.uv) {
      map.flipY = true;
      material = new T.MeshPhongMaterial({ color: 0xffffff, map, shininess: 8, skinning: true });
    } else {
      paintVertices(mesh, def);
      material = new T.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, shininess: 8, skinning: true });
    }
    material.transparent = false;
    material.opacity = 1;
    material.side = T.FrontSide;
    mesh.material = material;
    group.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) { o.visible = true; o.frustumCulled = false; }
      if (o.isMesh && o !== mesh) o.visible = false;
    });
    stripRootMotion(run);

    const clips = { run };
    await Promise.all(['idle', 'roll', 'jump'].map(async (name) => {
      try {
        const g = await loadFbx(`${base}${name}.fbx`);
        if (g.animations[0]) clips[name] = stripRootMotion(g.animations[0]);
      } catch (e) { /* synthesised later */ }
    }));

    const { lo, hi } = measure(group, mesh, run);
    sources[id] = { def, group, mesh, clips, scale: TARGET_HEIGHT / (hi - lo), ground: lo, verts, map };
  }

  /** Loads (once) the FBX sets for these ids. Never rejects: a character that fails keeps its procedural runner. */
  function ensure(ids) {
    const defs = window.CHARACTERS;
    return Promise.all([].concat(ids).map((id) => {
      used[id] = Date.now();
      if (sources[id]) return true;
      if (failed[id]) return false;
      if (!pending[id]) {
        const def = defs.find((d) => d.id === id);
        pending[id] = (def ? loadOne(def) : Promise.reject(new Error('unknown character')))
          .then(() => true, () => { failed[id] = true; return false; })
          .then((ok) => { delete pending[id]; return ok; });
      }
      return pending[id];
    })).then((r) => r.every(Boolean));
  }

  /** Frees the least recently used characters that are not in `keep`. */
  function trim(keep) {
    const spare = Object.keys(sources).filter((id) => keep.indexOf(id) < 0).sort((a, b) => (used[b] || 0) - (used[a] || 0));
    spare.slice(Math.max(0, MAX_KEPT - keep.length)).forEach((id) => {
      const src = sources[id];
      src.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      if (src.map) src.map.dispose();
      delete sources[id];
    });
  }

  /* ---------------- instances ---------------- */
  function cloneSkinned(source) {
    const toSource = new Map(), toClone = new Map(), clone = source.clone();
    const walk = (a, b) => { toSource.set(b, a); toClone.set(a, b); a.children.forEach((c, i) => walk(c, b.children[i])); };
    walk(source, clone);
    clone.traverse((node) => {
      if (!node.isSkinnedMesh) return;
      const src = toSource.get(node), skel = src.skeleton;
      node.skeleton = new T.Skeleton(skel.bones.map((b) => toClone.get(b)), skel.boneInverses);
      node.bind(node.skeleton, src.bindMatrix);
    });
    return clone;
  }

  const bone = (model, part) => {
    let found = null;
    model.traverse((o) => { if (!found && o.isBone && new RegExp(part + '$', 'i').test(o.name)) found = o; });
    return found;
  };

  function create(def, opts) {
    const src = sources[def.id];
    if (!src) return null;
    if (opts && opts.chaser && !CHASER_OK[def.id]) return null;
    const root = new T.Group();
    const model = cloneSkinned(src.group);
    const spin = new T.Group();            // used by the synthesised roll
    const lift = TARGET_HEIGHT * 0.45;
    spin.position.y = lift;
    model.scale.multiplyScalar(src.scale);
    model.position.set(0, -src.ground * src.scale - lift, 0);
    model.rotation.y = Math.PI;            // Mixamo faces +Z; the game runs towards -Z
    spin.add(model);
    root.add(spin);

    const shadow = new T.Mesh(new T.CircleGeometry(0.55, 20), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.17;
    root.add(shadow);

    const mixer = new T.AnimationMixer(model);
    const actions = {};
    Object.keys(src.clips).forEach((k) => {
      const a = mixer.clipAction(src.clips[k]);
      if (k === 'jump' || k === 'roll') { a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; }
      actions[k] = a;
    });

    root.updateMatrixWorld(true);
    const fbx = { model, spin, mixer, actions, cur: null, curAction: null, held: null, magnet: null, hand: null, twist: [], lift, rolling: 0 };
    TWIST.forEach(([part, w]) => { const b = bone(model, part); if (b) fbx.twist.push([b, w]); });

    // Props held in the right hand. They are sized in world units, so undo the bone's scale.
    const hand = bone(model, 'RightHand');
    if (hand && window.Runners && window.Runners.makeProp) {
      const ws = hand.getWorldScale(new T.Vector3()).x || 1;
      const mount = (obj) => { obj.scale.setScalar(0.75 / ws); obj.position.set(0, 0.07 / ws, 0); hand.add(obj); return obj; };
      // Carry has no prop in the procedural model; his FBX holds a small studio mic.
      const held = window.Runners.makeProp(def.id === 'carry' ? Object.assign({}, def.model, { prop: 'mic' }) : def.model);
      if (held) { fbx.held = mount(held); if (def.id === 'carry') held.scale.multiplyScalar(0.8); }
      fbx.magnet = mount(window.Runners.makeMagnet());
      fbx.magnet.visible = false;
      fbx.hand = hand;
    }
    return { def, root, shadow, fine: [], look: 0, magnet: false, speedScale: 1, fbx };
  }

  function setAction(f, name, ts, at) {
    const next = f.actions[name];
    if (!next) return null;
    if (f.cur !== name) {
      next.reset();
      next.enabled = true;
      next.paused = false;
      next.setEffectiveWeight(1);
      next.setEffectiveTimeScale(ts);
      if (at !== undefined) next.time = at;
      else if (name === 'run' && !f.curAction) next.time = Math.random() * next.getClip().duration;
      next.play();
      if (f.curAction) f.curAction.crossFadeTo(next, FADE, false);
      f.cur = name;
      f.curAction = next;
    } else {
      next.setEffectiveTimeScale(ts);
    }
    return next;
  }

  /** Same pose names as the procedural runners. */
  function animate(r, pose, t, dt) {
    const f = r.fbx;
    let want = 'run', ts = Math.max(0.8, Math.min(1.6, 0.9 + (r.speedScale - 1) * 0.9)), at, frozen = false;
    let spinning = false;
    switch (pose) {
      case 'talk': case 'patrol': case 'peek': want = 'idle'; ts = 1; break;
      case 'cheer': want = 'idle'; ts = 1.8; break;
      case 'scared': case 'fall': want = 'idle'; ts = 2.2; break;
      case 'board': want = 'idle'; ts = 0.8; break;
      case 'jump': want = 'jump'; ts = 2.7; break;
      case 'fly': want = 'jump'; ts = 0; at = 0.9; frozen = true; break;
      case 'roll': want = 'roll'; ts = 1.8; break;
      default: break;
    }
    if (!f.actions[want]) {
      // Missing clip: hold a running pose, and tuck-and-spin for a missing roll.
      spinning = want === 'roll';
      want = 'run';
      ts = want === 'run' && (pose === 'roll' || pose === 'jump' || pose === 'fly' || pose === 'talk') ? 0 : ts;
      if (ts === 0) { at = 0.1; frozen = true; }
    }
    setAction(f, want, ts, at);
    if (frozen && f.curAction) { f.curAction.paused = false; f.curAction.setEffectiveTimeScale(0); }
    f.mixer.update(dt);

    f.spin.rotation.x = spinning ? -t * 14 : 0;
    f.spin.scale.setScalar(spinning ? 0.8 : 1);

    // Over-the-shoulder look, applied after the animation so it layers on top of it.
    const k = r.look || 0;
    if (k > 0) {
      f.twist.forEach(([b, w]) => {
        b.quaternion.multiply(new T.Quaternion().setFromAxisAngle(AXIS_Y, TWIST_SIGN * k * w));
      });
    }
    if (f.held) f.held.visible = !r.magnet;
    if (f.magnet) f.magnet.visible = !!r.magnet;
    if (f.hand) {
      // Keep the prop upright (leaning slightly forward) however the hand is turned by the animation.
      r.root.updateMatrixWorld(true);
      f.hand.getWorldQuaternion(QH).invert();
      r.root.getWorldQuaternion(QR).multiply(TILT).premultiply(QH);
      if (f.held) f.held.quaternion.copy(QR);
      if (f.magnet) f.magnet.quaternion.copy(QR);
    }
  }

  window.ModelCharacterLoader = {
    ensure, trim, create, animate,
    has: (id) => !!sources[id],
    failed: (id) => !!failed[id],
    canChase: (id) => !!CHASER_OK[id],
    _tools: { simplify, exportLite, loadFbx }
  };
})();
