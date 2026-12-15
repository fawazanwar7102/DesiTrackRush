/*
 * Smooth stylised runners: lathe-turned torsos, tapered capsule limbs, chunky sneakers,
 * sculpted hair, and the character's real comic face mapped onto the head.
 * Models face -Z (the running direction). Geometry, materials and textures are shared.
 */
(function () {
  'use strict';
  const T = THREE;
  const cache = {};
  const memo = (key, make) => cache[key] || (cache[key] = make());
  const mat = (c) => memo('m' + c, () => new T.MeshLambertMaterial({ color: c }));
  const M = (m) => (typeof m === 'number' ? mat(m) : m);
  const unit = () => memo('unit', () => new T.SphereGeometry(1, 20, 14));
  const cyl = (rt, rb, h, s) => memo(`cy${rt},${rb},${h},${s}`, () => new T.CylinderGeometry(rt, rb, h, s || 12));
  const css = (n) => '#' + n.toString(16).padStart(6, '0');

  /** Tapered capsule hanging from y = 0 (top sphere of radius r1) down to y = -len (bottom sphere r0). */
  const capsule = (r0, r1, len) => memo(`cp${r0},${r1},${len}`, () => {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
      pts.push(new T.Vector2(Math.max(0.0001, r0 * Math.cos(a)), -len + r0 * Math.sin(a)));
    }
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      pts.push(new T.Vector2(Math.max(0.0001, r1 * Math.cos(a)), r1 * Math.sin(a)));
    }
    return new T.LatheGeometry(pts, 14);
  });

  const TORSO = [[0.001, -0.13], [0.28, -0.13], [0.30, -0.05], [0.31, 0.12], [0.34, 0.3], [0.375, 0.46],
    [0.385, 0.56], [0.36, 0.67], [0.28, 0.735], [0.14, 0.77], [0.001, 0.78]];
  const torsoGeo = (long) => memo('torso' + long, () => new T.LatheGeometry(
    TORSO.map((p, i) => new T.Vector2(p[0] + (long && i < 3 ? 0.03 : 0), p[1] - (long && i < 3 ? 0.08 : 0))), 22));

  function mesh(parent, geometry, material, x, y, z) {
    const o = new T.Mesh(geometry, M(material));
    o.position.set(x || 0, y || 0, z || 0);
    parent.add(o);
    return o;
  }

  function ell(parent, material, rx, ry, rz, x, y, z) {
    const o = mesh(parent, unit(), material, x, y, z);
    o.scale.set(rx, ry, rz);
    return o;
  }

  function grp(parent, x, y, z) {
    const g = new T.Group();
    g.position.set(x || 0, y || 0, z || 0);
    parent.add(g);
    return g;
  }

  function canvasMaterial(key, w, h, draw, repeat) {
    return memo('t' + key, () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      const tex = new T.CanvasTexture(c);
      if (repeat) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
      return new T.MeshLambertMaterial({ map: tex });
    });
  }

  function plaid(m) {
    return canvasMaterial('plaid' + m.topColor, 128, 128, (g, w, h) => {
      g.fillStyle = css(m.topColor);
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(10,10,10,0.55)';
      for (let i = 0; i < w; i += 32) { g.fillRect(i, 0, 16, h); g.fillRect(0, i, w, 16); }
    }, [5, 3]);
  }

  // The lathe's u = 0.5 is the front of the torso.
  function shirtFront(m) {
    return canvasMaterial('text' + m.shirtText.join(), 512, 256, (g, w, h) => {
      g.fillStyle = css(m.topColor);
      g.fillRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, 0);
      g.scale(1, 0.78);
      g.fillStyle = '#f6efdc';
      g.textAlign = 'center';
      g.font = 'italic bold 34px sans-serif';
      g.fillText(m.shirtText[0], 0, 112);
      g.fillText(m.shirtText[1], 0, 152);
      g.fillStyle = '#f2b32c';
      g.fillRect(-46, 164, 92, 6);
      g.restore();
    });
  }

  /** The comic face as a curved decal over the front of the skull. */
  function faceMaterial(id) {
    const canvas = window.CharacterArt && window.CharacterArt.faces[id];
    if (!canvas) return null;
    return memo('face' + id, () => new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: 0xf0f0f0
    }));
  }

  const patchGeo = () => memo('patch', () => new T.SphereGeometry(0.408, 28, 20, 1.5 * Math.PI - 0.88, 1.76, 0.3 * Math.PI, 0.52 * Math.PI));
  const backHair = () => memo('backhair', () => new T.SphereGeometry(0.44, 22, 14, 1.5 * Math.PI + 0.92, 2 * Math.PI - 1.84, 0, 0.58 * Math.PI));
  const topHair = () => memo('tophair', () => new T.SphereGeometry(0.44, 22, 12, 0, 2 * Math.PI, 0, 0.3 * Math.PI));

  function buildHair(skull, m) {
    const c = m.hairColor;
    mesh(skull, backHair(), c);
    mesh(skull, topHair(), c);
    if (m.hair === 'quiff') {
      ell(skull, c, 0.2, 0.09, 0.24, 0.02, 0.37, -0.2).rotation.x = 0.3;
      ell(skull, c, 0.09, 0.08, 0.12, 0.2, 0.33, -0.2);
    } else if (m.hair === 'curly' || m.hair === 'messy') {
      const r = m.hair === 'messy' ? 0.15 : 0.125;
      [[0, .43, -.02], [.2, .38, -.08], [-.2, .38, -.08], [.3, .27, .06], [-.3, .27, .06], [0, .33, .26],
        [0, .42, -.22], [.16, .12, .36], [-.16, .12, .36], [0.2, .38, -.24], [-.2, .38, -.24], [0, .34, -.3]]
        .forEach((p) => ell(skull, c, r, r * 0.95, r, p[0], p[1], p[2]));
      if (m.hair === 'messy') {
        [[.12, .5, -.05, .3], [-.14, .5, 0, -.3], [0, .54, -.18, 0]].forEach((p) => {
          const spike = mesh(skull, cyl(0.0, 0.07, 0.2, 6), c, p[0], p[1], p[2]);
          spike.rotation.z = p[3];
        });
      }
    } else if (m.hair === 'side') {
      ell(skull, c, 0.3, 0.13, 0.26, -0.1, 0.4, -0.1).rotation.z = 0.25;
      ell(skull, c, 0.12, 0.1, 0.12, 0.22, 0.36, -0.12);
    }
  }

  // Only used when a character's PNG is missing, so the model still has a face.
  function fallbackFace(skull, m) {
    [-0.13, 0.13].forEach((x) => {
      ell(skull, 0xffffff, 0.06, 0.06, 0.04, x, 0.03, -0.36);
      ell(skull, 0x1a1a1a, 0.03, 0.03, 0.03, x, 0.03, -0.395);
      ell(skull, m.hairColor, 0.07, 0.02, 0.03, x, 0.13, -0.37);
    });
    ell(skull, m.skin, 0.045, 0.05, 0.05, 0, -0.05, -0.395);
    if (m.extras.indexOf('mustache') >= 0) ell(skull, m.hairColor, 0.15, 0.04, 0.05, 0, -0.13, -0.385);
    else ell(skull, 0x7a3530, 0.07, 0.02, 0.03, 0, -0.15, -0.385);
    if (m.extras.indexOf('beard') >= 0) ell(skull, m.hairColor, 0.24, 0.12, 0.2, 0, -0.24, -0.2);
    if (m.extras.indexOf('shades') >= 0) ell(skull, 0x10131c, 0.3, 0.07, 0.05, 0, 0.04, -0.37);
  }

  function buildProp(hand, m) {
    const p = grp(hand, 0, -0.04, -0.04);
    if (m.prop === 'mic') {
      mesh(p, cyl(0.045, 0.04, 0.34, 10), 0x222222, 0, 0.12, 0);
      ell(p, 0x15161a, 0.13, 0.17, 0.13, 0, 0.36, 0);
      mesh(p, cyl(0.1, 0.1, 0.035, 12), 0xb8bcc4, 0, 0.25, 0);
    } else if (m.prop === 'chessboard') {
      const face = canvasMaterial('chess', 128, 128, (g) => {
        g.fillStyle = '#6b3d1c';
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
          g.fillStyle = (i + j) % 2 ? '#5a3018' : '#f0d9a8';
          g.fillRect(8 + i * 14, 8 + j * 14, 14, 14);
        }
      });
      const wood = mat(0x7a4a22);
      mesh(p, memo('chessbox', () => new T.BoxGeometry(0.08, 0.6, 0.6)), [face, face, wood, wood, wood, wood], 0.1, 0.1, -0.08);
    } else if (m.prop === 'lotus') {
      mesh(p, cyl(0.022, 0.022, 0.36, 6), 0x2f8f3a, 0, 0.1, 0);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const petal = ell(p, 0xff5fa8, 0.07, 0.12, 0.07, Math.cos(a) * 0.11, 0.33, Math.sin(a) * 0.11);
        petal.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      }
      ell(p, 0xff8ec2, 0.09, 0.08, 0.09, 0, 0.36, 0);
      ell(p, 0xffd53d, 0.045, 0.045, 0.045, 0, 0.45, 0);
    } else if (m.prop === 'lathi') {
      mesh(p, cyl(0.04, 0.045, 1.35, 8), 0x8a5524, 0, 0.42, 0);
      mesh(p, cyl(0.05, 0.05, 0.12, 8), 0x2a1a0c, 0, 1.06, 0);
    } else {
      return null;
    }
    return p;
  }

  /** Red and silver horseshoe magnet, held instead of the prop while the Magnet power-up is on. */
  function buildMagnet() {
    const g = new T.Group();
    const arc = mesh(g, memo('magArc', () => new T.TorusGeometry(0.15, 0.05, 10, 20, Math.PI)), 0xd7263d, 0, 0.12, 0);
    arc.rotation.z = 0;
    [-0.15, 0.15].forEach((x) => {
      mesh(g, cyl(0.05, 0.05, 0.12, 10), 0xd7263d, x, 0.06, 0);
      mesh(g, cyl(0.052, 0.052, 0.07, 10), 0xdfe3ea, x, -0.015, 0);
    });
    g.rotation.z = Math.PI;
    g.position.y = 0.2;
    const holder = new T.Group();
    holder.add(g);
    return holder;
  }

  function create(def) {
    const m = def.model;
    const fine = [];
    const tiny = (o) => { fine.push(o); return o; };
    const root = new T.Group();
    const body = grp(root, 0, 0, 0);
    const hips = grp(body, 0, 0.82, 0);
    const sleeve = m.top === 'plaid' ? plaid(m) : mat(m.topColor);
    const torsoMat = m.shirtText ? shirtFront(m) : sleeve;
    const long = m.top === 'suit' || m.top === 'uniform' || m.top === 'hoodie';

    // Torso: tapered, rounded, slightly flattened front to back.
    const torso = grp(hips, 0, 0, 0);
    mesh(torso, torsoGeo(long), torsoMat).scale.set(1, 1, 0.72);
    ell(hips, m.pants, 0.29, 0.2, 0.22, 0, -0.2, 0);
    mesh(torso, cyl(0.1, 0.115, 0.2, 10), m.skin, 0, 0.82, 0);

    if (m.top === 'suit') {
      ell(torso, m.shirtColor, 0.12, 0.22, 0.03, 0, 0.56, -0.262);
      ell(torso, 0x232d5a, 0.075, 0.24, 0.03, 0.15, 0.5, -0.255).rotation.z = 0.3;
      ell(torso, 0x232d5a, 0.075, 0.24, 0.03, -0.15, 0.5, -0.255).rotation.z = -0.3;
      ell(torso, 0x1a2250, 0.05, 0.22, 0.025, 0, 0.44, -0.28);
      ell(torso, 0x1a2250, 0.065, 0.055, 0.035, 0, 0.64, -0.275);
      tiny(ell(torso, 0xffffff, 0.06, 0.03, 0.02, 0.21, 0.46, -0.262));
      ell(torso, m.shirtColor, 0.16, 0.05, 0.12, 0, 0.78, -0.04);
      const belt = mesh(hips, memo('belt', () => new T.TorusGeometry(0.3, 0.03, 8, 22)), 0x101010, 0, 0.04, 0);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1, 0.78, 1);
    } else if (m.top === 'plaid') {
      ell(torso, 0x181818, 0.025, 0.3, 0.02, 0, 0.36, -0.275);
      ell(torso, sleeve, 0.2, 0.05, 0.15, 0, 0.78, -0.02);
    } else if (m.top === 'hoodie') {
      tiny(ell(torso, m.shirtColor, 0.1, 0.27, 0.03, 0, 0.42, -0.255));
      [-0.11, 0.11].forEach((x) => tiny(mesh(torso, cyl(0.009, 0.009, 0.56, 5), 0x9aa2ad, x, 0.4, -0.262)));
      ell(torso, m.topColor, 0.27, 0.16, 0.15, 0, 0.74, 0.19);
      
    } else if (m.top === 'uniform') {
      const belt = mesh(hips, memo('belt2', () => new T.TorusGeometry(0.3, 0.045, 8, 22)), 0x6b3a18, 0, 0.04, 0);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1, 0.78, 1);
      ell(torso, 0xd8d8d8, 0.07, 0.05, 0.03, 0, 0.05, -0.262);
      [-0.17, 0.17].forEach((x) => tiny(ell(torso, 0xb08a4c, 0.085, 0.065, 0.02, x, 0.36, -0.262)));
      tiny(mesh(torso, cyl(0.008, 0.008, 0.5, 5), 0xa07a3c, 0, 0.36, -0.275));
      [-0.3, 0.3].forEach((x) => ell(torso, 0x8a6a35, 0.1, 0.04, 0.13, x, 0.71, 0).rotation.z = x > 0 ? -0.35 : 0.35);
    }

    // Head: skull, ears, face decal, hair.
    const head = grp(torso, 0, 1.14, 0);
    const skull = grp(head, 0, 0, 0);
    skull.scale.set(1, 1.04, 0.98);
    ell(skull, m.skin, 0.4, 0.4, 0.4);
    [-0.4, 0.4].forEach((x) => ell(skull, m.skin, 0.05, 0.09, 0.07, x, -0.02, 0.03));
    const faceMat = faceMaterial(def.id);
    if (faceMat) mesh(skull, patchGeo(), faceMat); else fallbackFace(skull, m);
    buildHair(skull, m);
    if (m.extras.indexOf('headphones') >= 0) {
      const band = mesh(head, memo('band', () => new T.TorusGeometry(0.46, 0.035, 8, 26, Math.PI)), 0x14161c, 0, 0.0, 0.02);
      band.scale.set(1, 1.02, 0.95);
      [-0.45, 0.45].forEach((x) => {
        mesh(head, cyl(0.15, 0.15, 0.1, 16), 0x14161c, x, 0, 0.03).rotation.z = Math.PI / 2;
        tiny(mesh(head, cyl(0.09, 0.09, 0.13, 14), 0x1e9bff, x, 0, 0.03)).rotation.z = Math.PI / 2;
      });
    }

    // Arms.
    const bare = m.top === 'tee' || m.top === 'uniform';
    const arms = [-1, 1].map((side) => {
      const shoulder = grp(torso, side * 0.43, 0.62, 0);
      ell(shoulder, sleeve, 0.13, 0.13, 0.13);
      mesh(shoulder, capsule(0.085, 0.105, 0.27), sleeve);
      const elbow = grp(shoulder, 0, -0.27, 0);
      mesh(elbow, capsule(0.068, 0.085, 0.25), bare ? mat(m.skin) : sleeve);
      const hand = grp(elbow, 0, -0.31, 0);
      ell(hand, m.skin, 0.088, 0.095, 0.088);
      if (m.top === 'suit') tiny(ell(hand, m.shirtColor, 0.085, 0.04, 0.085, 0, 0.07, 0));
      if (side === -1) tiny(ell(hand, 0x15151a, 0.09, 0.03, 0.09, 0, 0.1, 0));
      return { shoulder, elbow, hand };
    });
    const prop = buildProp(arms[1].hand, m);
    const magnet = buildMagnet();
    magnet.position.set(0, -0.02, -0.04);
    magnet.visible = false;
    arms[1].hand.add(magnet);

    // Legs and chunky sneakers.
    const legs = [-1, 1].map((side) => {
      const hip = grp(hips, side * 0.17, -0.02, 0);
      mesh(hip, capsule(0.112, 0.14, 0.34), m.pants);
      const knee = grp(hip, 0, -0.34, 0);
      mesh(knee, capsule(0.092, 0.112, 0.26), m.pants);
      ell(knee, m.shoes, 0.155, 0.12, 0.27, 0, -0.34, -0.06);
      ell(knee, 0xf4f4f4, 0.165, 0.05, 0.29, 0, -0.41, -0.06);
      tiny(ell(knee, 0xffffff, 0.125, 0.085, 0.12, 0, -0.33, -0.2));
      tiny(ell(knee, 0xffffff, 0.1, 0.03, 0.12, 0, -0.27, -0.1));
      return { hip, knee };
    });

    const shadow = mesh(root, memo('shadowG', () => new T.CircleGeometry(0.55, 20)),
      memo('shadowM', () => new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false })), 0, 0.17, 0);
    shadow.rotation.x = -Math.PI / 2;

    return { def, root, body, hips, torso, head, arms, legs, shadow, prop, magnetProp: magnet, fine, look: 0, magnet: false };
  }

  /** Small decorative parts are hidden on the far chasers while running to save draw calls. */
  function setDetail(r, on) { r.fine.forEach((o) => { o.visible = on; }); }

  /*
   * Positive x-rotation swings a hanging limb forwards (-Z); negative leans the body forwards.
   * pose: run | catch | cheer | jump | roll | fly | board | fall | scared | talk | patrol | peek | startle
   * r.look (0..1) twists the head and torso over the shoulder towards the camera.
   */
  function animate(r, pose, t) {
    const [L, R] = r.arms, [ll, rl] = r.legs;
    const s = Math.sin(t * 13), c = Math.cos(t * 13);
    r.body.rotation.set(0, 0, 0);
    r.body.position.set(0, 0, 0);
    r.body.scale.setScalar(1);
    r.hips.position.y = 0.82;
    r.torso.rotation.set(0, 0, 0);
    r.head.rotation.set(0, 0, 0);
    if (r.prop) r.prop.rotation.set(0, 0, 0);
    L.shoulder.rotation.set(0, 0, -0.12);
    R.shoulder.rotation.set(0, 0, 0.12);
    L.elbow.rotation.set(1.2, 0, 0);
    R.elbow.rotation.set(1.2, 0, 0);
    ll.hip.rotation.set(0, 0, 0);
    rl.hip.rotation.set(0, 0, 0);
    ll.knee.rotation.x = rl.knee.rotation.x = 0;

    const stride = () => {
      ll.hip.rotation.x = s * 0.95;
      rl.hip.rotation.x = -s * 0.95;
      ll.knee.rotation.x = -Math.max(0, -c) * 1.5 - 0.15;
      rl.knee.rotation.x = -Math.max(0, c) * 1.5 - 0.15;
      r.hips.position.y += Math.abs(c) * 0.08;
      r.torso.rotation.x = -0.18;
    };

    if (pose === 'run' || pose === 'catch') {
      stride();
      L.shoulder.rotation.x = -s * 0.9;
      R.shoulder.rotation.x = s * 0.9;
      if (pose === 'catch') {
        R.shoulder.rotation.set(2.5 + Math.sin(t * 15) * 0.4, 0, 0.35);
        R.elbow.rotation.x = 0.4;
      }
    } else if (pose === 'startle') {
      stride();
      L.shoulder.rotation.set(2.6, 0, -0.5);
      R.shoulder.rotation.set(2.6, 0, 0.5);
      L.elbow.rotation.x = R.elbow.rotation.x = 0.3;
    } else if (pose === 'cheer') {
      r.hips.position.y += Math.abs(Math.sin(t * 9)) * 0.05;
      ll.hip.rotation.z = -0.15;
      rl.hip.rotation.z = 0.15;
      R.shoulder.rotation.set(2.7 + Math.sin(t * 11) * 0.35, 0, 0.35);
      R.elbow.rotation.x = 0.3;
      L.shoulder.rotation.set(0.1, 0, -0.6);
      L.elbow.rotation.x = 1.6;
      r.torso.rotation.x = -0.1;
      r.head.rotation.x = -0.15 + Math.sin(t * 7) * 0.05;
    } else if (pose === 'scared') {
      const shake = Math.sin(t * 32) * 0.05;
      r.hips.position.y = 0.66;
      r.torso.rotation.x = 0.22;
      r.head.rotation.set(0.2, shake, 0);
      ll.hip.rotation.x = rl.hip.rotation.x = 0.9;
      ll.knee.rotation.x = rl.knee.rotation.x = -1.5;
      L.shoulder.rotation.set(1.6 + shake, 0, -0.35);
      R.shoulder.rotation.set(1.6 - shake, 0, 0.35);
      L.elbow.rotation.x = R.elbow.rotation.x = 2.1;
    } else if (pose === 'talk') {
      r.hips.position.y += Math.abs(Math.sin(t * 5)) * 0.02;
      r.torso.rotation.set(0.04, Math.sin(t * 1.7) * 0.14, 0);
      r.head.rotation.set(Math.sin(t * 9) * 0.07, Math.sin(t * 2.1) * 0.16, Math.sin(t * 1.3) * 0.05);
      L.shoulder.rotation.set(0.9 + Math.sin(t * 4.2) * 0.5, 0, -0.5 + Math.sin(t * 2.2) * 0.2);
      L.elbow.rotation.x = 1.1 + Math.sin(t * 4.2 + 1) * 0.4;
      R.shoulder.rotation.set(1.1 + Math.sin(t * 3.1) * 0.2, 0, 0.2);
      R.elbow.rotation.x = 1.5 + Math.sin(t * 3.1) * 0.2;
      ll.hip.rotation.z = -0.06;
      rl.hip.rotation.z = 0.06;
      ll.knee.rotation.x = rl.knee.rotation.x = -0.05;
    } else if (pose === 'patrol') {
      // Hand on hip, lathi twirling out to the side.
      r.hips.position.y += Math.abs(Math.sin(t * 3)) * 0.015;
      r.torso.rotation.set(0, Math.sin(t * 1.4) * 0.12, 0);
      r.head.rotation.set(-0.05, Math.sin(t * 1.1) * 0.22, 0);
      L.shoulder.rotation.set(0.15, 0, -0.65);
      L.elbow.rotation.x = 1.6;
      R.shoulder.rotation.set(0.1, 0, 1.0);
      R.elbow.rotation.x = 0.35;
      if (r.prop) r.prop.rotation.x = t * 6.5;
      ll.hip.rotation.z = -0.12;
      rl.hip.rotation.z = 0.12;
    } else if (pose === 'peek') {
      r.torso.rotation.set(0.12, 0.3, 0.3 + Math.sin(t * 2.4) * 0.05);
      r.head.rotation.set(0.05, 0.15, -0.3);
      L.shoulder.rotation.set(1.6, 0, -0.2);
      L.elbow.rotation.x = 1.7;
      R.shoulder.rotation.set(1.0, 0, 0.5 + Math.sin(t * 5) * 0.2);
      R.elbow.rotation.x = 0.9;
      ll.hip.rotation.x = 0.25;
      rl.hip.rotation.x = -0.15;
      ll.knee.rotation.x = -0.35;
    } else if (pose === 'jump') {
      ll.hip.rotation.x = 1.0;
      ll.knee.rotation.x = -1.5;
      rl.hip.rotation.x = -0.35;
      rl.knee.rotation.x = -0.9;
      L.shoulder.rotation.set(2.3, 0, -0.4);
      R.shoulder.rotation.set(2.0, 0, 0.4);
    } else if (pose === 'roll') {
      const a = -t * 14;
      r.hips.position.y = 0.05;
      r.body.rotation.x = a;
      r.body.position.set(0, 0.55 - Math.cos(a) * 0.1, 0);
      r.body.scale.setScalar(0.75);
      ll.hip.rotation.x = rl.hip.rotation.x = 1.9;
      ll.knee.rotation.x = rl.knee.rotation.x = -2.2;
      L.shoulder.rotation.x = R.shoulder.rotation.x = 1.2;
    } else if (pose === 'fly') {
      r.body.rotation.x = -0.9;
      r.body.position.y = 0.4;
      ll.knee.rotation.x = rl.knee.rotation.x = -0.4 + s * 0.2;
      L.shoulder.rotation.set(2.9, 0, -0.2);
      R.shoulder.rotation.set(2.9, 0, 0.2);
      L.elbow.rotation.x = R.elbow.rotation.x = 0.1;
    } else if (pose === 'board') {
      r.torso.rotation.set(-0.15, 0, Math.sin(t * 3) * 0.06);
      r.hips.position.y = 0.74;
      ll.hip.rotation.set(0.35, 0, -0.35);
      rl.hip.rotation.set(-0.1, 0, 0.35);
      ll.knee.rotation.x = rl.knee.rotation.x = -0.45;
      L.shoulder.rotation.set(0.3, 0, -1.2);
      R.shoulder.rotation.set(0.3, 0, 1.2);
      L.elbow.rotation.x = R.elbow.rotation.x = 0.3;
    } else if (pose === 'fall') {
      r.body.rotation.x = -1.35;
      r.body.position.y = 0.3;
      L.shoulder.rotation.set(2.4, 0, -0.8);
      R.shoulder.rotation.set(2.4, 0, 0.8);
      ll.hip.rotation.x = 0.7;
      rl.hip.rotation.x = 0.2;
    }

    if (r.prop) r.prop.visible = !r.magnet;
    r.magnetProp.visible = !!r.magnet;
    const k = r.look || 0;
    if (k > 0) {
      r.torso.rotation.y += k * 0.7;
      r.head.rotation.y += k * 1.9;
      r.head.rotation.x += k * 0.12;
      r.head.rotation.z += Math.sin(t * 34) * 0.07 * k;
    }
  }

  const makeProp = (model) => {
    const holder = new T.Group();
    const p = buildProp(holder, model);
    if (!p) return null;
    holder.position.set(0, 0, 0);
    return holder;
  };

  // FBX characters (when their files exist) take over from the procedural runner.
  window.Runners = {
    create(def, opts) {
      const fbx = window.ModelCharacterLoader && window.ModelCharacterLoader.create(def, opts);
      return fbx || create(def);
    },
    animate(r, pose, t, dt) {
      if (r.fbx) window.ModelCharacterLoader.animate(r, pose, t, dt); else animate(r, pose, t);
    },
    setDetail,
    makeProp,
    makeMagnet: buildMagnet
  };
})();
