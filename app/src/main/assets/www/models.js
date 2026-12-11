/* Articulated chibi runners built from primitives. Models face -Z (the running direction). */
(function () {
  'use strict';
  const T = THREE;
  const cache = {};
  const geo = (key, make) => cache[key] || (cache[key] = make());
  const mat = (color) => geo('m' + color, () => new T.MeshLambertMaterial({ color }));
  const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
  const cyl = (a, b, h, s) => geo(`c${a},${b},${h},${s}`, () => new T.CylinderGeometry(a, b, h, s || 10));
  const sphere = (r) => geo('s' + r, () => new T.SphereGeometry(r, 16, 12));

  function add(parent, geometry, material, x, y, z) {
    const m = new T.Mesh(geometry, typeof material === 'number' ? mat(material) : material);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }

  function group(parent, x, y, z) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  function canvasMaterial(key, w, h, draw) {
    return geo('t' + key, () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      return new T.MeshLambertMaterial({ map: new T.CanvasTexture(c) });
    });
  }

  const css = (n) => '#' + n.toString(16).padStart(6, '0');

  function plaid(m) {
    return canvasMaterial('plaid' + m.topColor, 128, 128, (g, w, h) => {
      g.fillStyle = css(m.topColor);
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(10,10,10,0.55)';
      for (let i = 0; i < w; i += 32) { g.fillRect(i, 0, 16, h); g.fillRect(0, i, w, 16); }
    });
  }

  function shirtFront(m) {
    return canvasMaterial('text' + m.shirtText.join(), 128, 128, (g, w, h) => {
      g.fillStyle = css(m.topColor);
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f6efdc';
      g.textAlign = 'center';
      g.font = 'italic bold 28px sans-serif';
      g.fillText(m.shirtText[0], w / 2, 50);
      g.fillText(m.shirtText[1], w / 2, 82);
      g.fillStyle = '#f2b32c';
      g.fillRect(30, 94, 68, 5);
    });
  }

  function buildHair(head, m) {
    const c = m.hairColor;
    const cap = add(head, geo('cap', () => new T.SphereGeometry(0.385, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), c, 0, 0.03, 0.02);
    cap.rotation.x = 0.35;
    if (m.hair === 'quiff') {
      add(head, sphere(0.17), c, 0.02, 0.35, -0.17).scale.set(1.35, 0.8, 1.1);
    } else if (m.hair === 'curly' || m.hair === 'messy') {
      const r = m.hair === 'messy' ? 0.15 : 0.12;
      [[0, .36, 0], [.2, .3, -.1], [-.2, .3, -.1], [.24, .22, .14], [-.24, .22, .14], [0, .25, .27],
        [0, .31, -.22], [.14, .08, .31], [-.14, .08, .31]].forEach((p) => add(head, sphere(r), c, p[0], p[1], p[2]));
    } else if (m.hair === 'side') {
      add(head, sphere(0.2), c, -0.1, 0.31, -0.08).scale.set(1.5, 0.65, 1.3);
    }
  }

  function buildFace(head, m) {
    [-0.12, 0.12].forEach((x) => {
      add(head, sphere(0.055), 0xffffff, x, 0.03, -0.32);
      add(head, sphere(0.03), 0x1a1a1a, x, 0.03, -0.37);
      add(head, box(0.13, 0.03, 0.03), m.hairColor, x, 0.13, -0.34);
    });
    add(head, sphere(0.055), m.skin, 0, -0.05, -0.36);
    [-0.36, 0.36].forEach((x) => add(head, sphere(0.08), m.skin, x, -0.02, 0).scale.set(0.6, 1, 0.8));
    const has = (e) => m.extras.indexOf(e) >= 0;
    if (has('beard')) add(head, sphere(0.22), m.hairColor, 0, -0.2, -0.15).scale.set(1.15, 0.6, 0.9);
    if (has('mustache')) {
      [-0.08, 0.08].forEach((x) => { add(head, box(0.17, 0.065, 0.07), m.hairColor, x, -0.12, -0.35).rotation.z = x > 0 ? -0.25 : 0.25; });
    } else {
      add(head, box(0.14, 0.025, 0.03), 0x7a3530, 0, -0.15, -0.355);
    }
    if (has('shades')) {
      [-0.13, 0.13].forEach((x) => add(head, box(0.2, 0.11, 0.04), 0x10131c, x, 0.04, -0.385));
      add(head, box(0.08, 0.025, 0.03), 0x10131c, 0, 0.07, -0.385);
    }
    if (has('headphones')) {
      const band = add(head, geo('band', () => new T.TorusGeometry(0.43, 0.035, 8, 20, Math.PI)), 0x14161c, 0, 0.04, 0.03);
      band.rotation.z = 0;
      [-0.42, 0.42].forEach((x) => {
        add(head, cyl(0.15, 0.15, 0.12, 14), 0x14161c, x, 0.0, 0.03).rotation.z = Math.PI / 2;
        add(head, cyl(0.09, 0.09, 0.14, 14), 0x1e9bff, x, 0.0, 0.03).rotation.z = Math.PI / 2;
      });
    }
  }

  function buildProp(hand, m) {
    const p = group(hand, 0, -0.04, -0.04);
    if (m.prop === 'mic') {
      add(p, cyl(0.04, 0.035, 0.34), 0x222222, 0, 0.08, 0);
      add(p, sphere(0.11), 0x15161a, 0, 0.3, 0).scale.set(1, 1.3, 1);
      add(p, cyl(0.075, 0.075, 0.03), 0xb8bcc4, 0, 0.2, 0);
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
      add(p, box(0.08, 0.6, 0.6), [face, face, wood, wood, wood, wood], 0.1, 0.1, -0.08);
    } else if (m.prop === 'lotus') {
      add(p, cyl(0.022, 0.022, 0.36), 0x2f8f3a, 0, 0.1, 0);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const petal = add(p, sphere(0.085), 0xff5fa8, Math.cos(a) * 0.11, 0.33, Math.sin(a) * 0.11);
        petal.scale.set(0.8, 1.35, 0.8);
        petal.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      }
      add(p, sphere(0.09), 0xff8ec2, 0, 0.36, 0);
      add(p, sphere(0.045), 0xffd53d, 0, 0.45, 0);
    } else if (m.prop === 'lathi') {
      add(p, cyl(0.04, 0.045, 1.35), 0x8a5524, 0, 0.42, 0);
      add(p, cyl(0.05, 0.05, 0.12), 0x2a1a0c, 0, 1.06, 0);
    }
  }

  function create(def) {
    const m = def.model;
    const root = new T.Group();
    const body = group(root, 0, 0, 0);        // rolls and leans
    const hips = group(body, 0, 0.82, 0);
    const sleeve = m.top === 'plaid' ? plaid(m) : mat(m.topColor);

    // Torso
    let torsoMat = sleeve;
    if (m.shirtText) {
      const front = shirtFront(m);
      torsoMat = [sleeve, sleeve, sleeve, sleeve, front, front];
    }
    const torso = group(hips, 0, 0, 0);
    add(torso, box(0.66, 0.68, 0.38), torsoMat, 0, 0.34, 0);
    add(torso, box(0.62, 0.16, 0.36), m.pants, 0, 0.0, 0);
    if (m.top === 'suit') {
      add(torso, box(0.24, 0.42, 0.03), m.shirtColor, 0, 0.47, -0.2);
      add(torso, box(0.09, 0.4, 0.03), 0x131a3d, 0, 0.42, -0.22);
      add(torso, box(0.12, 0.07, 0.02), 0xffffff, 0.2, 0.5, -0.2);
      add(torso, box(0.34, 0.09, 0.36), m.shirtColor, 0, 0.7, 0);
      add(torso, box(0.02, 0.28, 0.02), 0x0c1028, 0, 0.14, 0.2);
    } else if (m.top === 'plaid') {
      add(torso, box(0.06, 0.62, 0.02), 0x181818, 0, 0.36, -0.2);
    } else if (m.top === 'hoodie') {
      add(torso, box(0.24, 0.62, 0.03), m.shirtColor, 0, 0.35, -0.2);
      add(torso, sphere(0.23), m.topColor, 0, 0.58, 0.19).scale.set(1.25, 0.8, 0.65);
      [-0.13, 0.13].forEach((x) => add(torso, box(0.025, 0.62, 0.02), 0x9aa2ad, x, 0.35, -0.21));
    } else if (m.top === 'uniform') {
      add(torso, box(0.68, 0.09, 0.4), 0x6b3a18, 0, 0.1, 0);
      add(torso, box(0.13, 0.1, 0.03), 0xd8d8d8, 0, 0.1, -0.21);
      [-0.17, 0.17].forEach((x) => add(torso, box(0.2, 0.16, 0.02), 0xb88f50, x, 0.44, -0.2));
      add(torso, box(0.15, 0.05, 0.02), 0x111111, -0.17, 0.56, -0.2);
      add(torso, box(0.09, 0.05, 0.02), 0xc0392b, 0.17, 0.56, -0.2);
      [-0.27, 0.27].forEach((x) => add(torso, box(0.17, 0.05, 0.3), 0x8a6a35, x, 0.7, 0));
    }

    // Head
    const head = group(torso, 0, 1.06, 0);
    add(head, sphere(0.37), m.skin);
    add(torso, cyl(0.1, 0.11, 0.12), m.skin, 0, 0.74, 0);
    buildHair(head, m);
    buildFace(head, m);

    // Arms
    const arms = [-1, 1].map((side) => {
      const shoulder = group(torso, side * 0.42, 0.62, 0);
      add(shoulder, cyl(0.11, 0.095, 0.34), sleeve, 0, -0.15, 0);
      const elbow = group(shoulder, 0, -0.32, 0);
      const bare = m.top === 'tee' || m.top === 'uniform';
      add(elbow, cyl(0.09, 0.075, 0.3), bare ? mat(m.skin) : sleeve, 0, -0.14, 0);
      const hand = group(elbow, 0, -0.32, 0);
      add(hand, sphere(0.09), m.skin);
      if (side === -1) add(hand, cyl(0.082, 0.082, 0.07), 0x15151a, 0, 0.09, 0);
      return { shoulder, elbow, hand };
    });
    buildProp(arms[1].hand, m);

    // Legs
    const legs = [-1, 1].map((side) => {
      const hip = group(hips, side * 0.18, -0.02, 0);
      add(hip, cyl(0.15, 0.12, 0.4), m.pants, 0, -0.19, 0);
      const knee = group(hip, 0, -0.39, 0);
      add(knee, cyl(0.12, 0.1, 0.34), m.pants, 0, -0.16, 0);
      add(knee, box(0.26, 0.15, 0.44), m.shoes, 0, -0.34, -0.07);
      add(knee, box(0.28, 0.06, 0.46), 0xf4f4f4, 0, -0.415, -0.07);
      add(knee, box(0.27, 0.07, 0.14), 0xffffff, 0, -0.33, -0.24);
      return { hip, knee };
    });

    const shadow = add(root, geo('shadow', () => new T.CircleGeometry(0.55, 20)),
      geo('shadowMat', () => new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false })), 0, 0.17, 0);
    shadow.rotation.x = -Math.PI / 2;

    return { def, root, body, hips, torso, head, arms, legs, shadow };
  }

  /** pose: 'run' | 'jump' | 'roll' | 'fly' | 'board' | 'fall' | 'catch' */
  function animate(r, pose, t, dt) {
    const [left, right] = r.arms, [ll, rl] = r.legs;
    const s = Math.sin(t * 13), c = Math.cos(t * 13);
    r.body.rotation.set(0, 0, 0);
    r.body.position.set(0, 0, 0);
    r.hips.position.y = 0.82;
    r.torso.rotation.set(0, 0, 0);
    left.shoulder.rotation.set(0, 0, -0.12);
    right.shoulder.rotation.set(0, 0, 0.12);
    left.elbow.rotation.x = right.elbow.rotation.x = 1.2;
    ll.hip.rotation.set(0, 0, 0);
    rl.hip.rotation.set(0, 0, 0);
    ll.knee.rotation.x = rl.knee.rotation.x = 0;

    // Rotating about +X swings a hanging limb backwards (+Z), so forward is negative-Z reach.
    if (pose === 'run' || pose === 'catch') {
      ll.hip.rotation.x = s * 0.95;
      rl.hip.rotation.x = -s * 0.95;
      ll.knee.rotation.x = -Math.max(0, -c) * 1.5 - 0.15;
      rl.knee.rotation.x = -Math.max(0, c) * 1.5 - 0.15;
      left.shoulder.rotation.x = -s * 0.9;
      right.shoulder.rotation.x = s * 0.9;
      r.hips.position.y += Math.abs(c) * 0.08;
      r.torso.rotation.x = -0.18;
      if (pose === 'catch') {
        // Waving the lathi (or a fist) overhead.
        right.shoulder.rotation.set(2.5 + Math.sin(t * 15) * 0.4, 0, 0.35);
        right.elbow.rotation.x = 0.4;
      }
    } else if (pose === 'jump') {
      ll.hip.rotation.x = 1.0;
      ll.knee.rotation.x = -1.5;
      rl.hip.rotation.x = -0.35;
      rl.knee.rotation.x = -0.9;
      left.shoulder.rotation.set(2.3, 0, -0.4);
      right.shoulder.rotation.set(2.0, 0, 0.4);
    } else if (pose === 'roll') {
      // Tuck and somersault around the body's middle.
      const a = -t * 14;
      r.hips.position.y = 0.05;
      r.body.rotation.x = a;
      r.body.position.set(0, 0.55 - Math.cos(a) * 0.1, 0);
      r.body.scale.setScalar(0.75);
      ll.hip.rotation.x = rl.hip.rotation.x = 1.9;
      ll.knee.rotation.x = rl.knee.rotation.x = -2.2;
      left.shoulder.rotation.x = right.shoulder.rotation.x = 1.2;
    } else if (pose === 'fly') {
      r.body.rotation.x = -0.9;
      r.body.position.y = 0.4;
      ll.knee.rotation.x = rl.knee.rotation.x = -0.4 + s * 0.2;
      left.shoulder.rotation.set(2.9, 0, -0.2);
      right.shoulder.rotation.set(2.9, 0, 0.2);
      left.elbow.rotation.x = right.elbow.rotation.x = 0.1;
    } else if (pose === 'board') {
      r.torso.rotation.set(-0.15, 0, Math.sin(t * 3) * 0.06);
      r.hips.position.y = 0.74;
      ll.hip.rotation.set(0.35, 0, -0.35);
      rl.hip.rotation.set(-0.1, 0, 0.35);
      ll.knee.rotation.x = rl.knee.rotation.x = -0.45;
      left.shoulder.rotation.set(0.3, 0, -1.2);
      right.shoulder.rotation.set(0.3, 0, 1.2);
      left.elbow.rotation.x = right.elbow.rotation.x = 0.3;
    } else if (pose === 'fall') {
      r.body.rotation.x = 1.35;
      r.body.position.y = 0.3;
      left.shoulder.rotation.set(2.4, 0, -0.8);
      right.shoulder.rotation.set(2.4, 0, 0.8);
      ll.hip.rotation.x = 0.7;
      rl.hip.rotation.x = 0.2;
    }
    if (pose !== 'roll') r.body.scale.setScalar(1);
  }

  window.Runners = { create, animate };
})();
