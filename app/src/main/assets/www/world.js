/* Indian Railways scenery, trains, obstacles, pickups and their object pools. */
(function () {
  'use strict';
  const T = THREE;
  const LANE = 2.4;
  // One set of train dimensions drives both the mesh below and the collision logic in game.js (ROOF is the roof top).
  const TRAIN_WIDTH = 2.1;
  const TRAIN_HEIGHT = 3.0;
  const ROOF = TRAIN_HEIGHT;
  const BODY_BOTTOM = 0.5;
  const ROOF_PLATE = 0.1;

  const shared = {};
  const once = (key, make) => shared[key] || (shared[key] = make());
  const lambert = (color) => once('m' + color, () => new T.MeshLambertMaterial({ color }));
  const box = (w, h, d) => once(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
  const cyl = (a, b, h, s) => once(`c${a},${b},${h},${s}`, () => new T.CylinderGeometry(a, b, h, s || 10));

  function add(parent, geometry, material, x, y, z) {
    const m = new T.Mesh(geometry, typeof material === 'number' ? lambert(material) : material);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }

  function texture(key, w, h, draw) {
    return once('tex' + key, () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new T.CanvasTexture(c);
      t.anisotropy = 4;
      return t;
    });
  }

  const textured = (key, w, h, draw) =>
    once('tm' + key, () => new T.MeshLambertMaterial({ map: texture(key, w, h, draw) }));

  function label(g, text, x, y, size, color) {
    g.fillStyle = color;
    g.font = `bold ${size}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x, y);
  }

  const LIVERY = {
    icf: { body: '#1f4f9c', band: '#ffd23f', window: '#bfe0ff', text: 'INDIAN RAILWAYS', textColor: '#10264f', roof: 0x7c8794 },
    rajdhani: { body: '#c0262c', band: '#d9dde3', window: '#25303f', text: 'RAJDHANI EXPRESS', textColor: '#a01b22', roof: 0xb9bec6 },
    vande: { body: '#f1f3f6', band: '#1c3f94', window: '#26354d', text: 'VANDE BHARAT', textColor: '#ffffff', roof: 0xd5d9df, nose: '#ff9933' },
    local: { body: '#e9e3d0', band: '#7b2d8e', window: '#3c4a5c', text: 'MUMBAI LOCAL', textColor: '#ffffff', roof: 0x6d6d75 }
  };

  function sideMaterial(kind) {
    const l = LIVERY[kind];
    return textured('side' + kind, 512, 128, (g, w, h) => {
      g.fillStyle = l.body;
      g.fillRect(0, 0, w, h);
      g.fillStyle = l.window;
      for (let x = 44; x < w - 70; x += 46) g.fillRect(x, 28, 30, 34);
      g.fillStyle = '#222a35';
      for (let x = 44; x < w - 70; x += 46) for (let y = 36; y < 62; y += 9) g.fillRect(x, y, 30, 2);
      [8, w - 32].forEach((x) => { g.fillStyle = '#2c3444'; g.fillRect(x, 22, 24, 96); g.fillStyle = l.window; g.fillRect(x + 5, 30, 14, 22); });
      g.fillStyle = l.band;
      g.fillRect(0, 70, w, 24);
      label(g, l.text, w / 2, 82, 19, l.textColor);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, 118, w, 10);
    });
  }

  function endMaterial(kind) {
    const l = LIVERY[kind];
    const map = texture('end' + kind, 128, 160, (g, w, h) => {
      g.fillStyle = kind === 'local' ? '#f4b400' : l.body;
      g.fillRect(0, 0, w, h);
      if (kind === 'local') {
        g.fillStyle = '#111';
        g.fillRect(18, 8, 92, 22);
        label(g, 'CST FAST', w / 2, 20, 16, '#ffb000');
        g.fillStyle = '#bfe0ff';
        g.fillRect(12, 38, 48, 46);
        g.fillRect(68, 38, 48, 46);
        g.fillStyle = '#7b2d8e';
        g.fillRect(0, 92, w, 26);
        [22, 106].forEach((x) => { g.fillStyle = '#fff8c4'; g.beginPath(); g.arc(x, 134, 10, 0, 7); g.fill(); });
      } else {
        // Painted cab: dark windscreen, livery band, and two glowing headlights.
        if (l.nose) { g.fillStyle = l.nose; g.fillRect(0, 150, w, 10); }
        g.fillStyle = '#10151d';
        g.fillRect(24, 20, 80, 62);
        g.fillStyle = 'rgba(160,200,255,0.25)';
        g.fillRect(28, 24, 34, 54);
        g.fillStyle = l.band;
        g.fillRect(0, 92, w, 22);
        [24, 104].forEach((x) => {
          const glow = g.createRadialGradient(x, 134, 2, x, 134, 17);
          glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.35, '#fff1a0'); glow.addColorStop(1, 'rgba(255,220,90,0)');
          g.fillStyle = glow;
          g.beginPath(); g.arc(x, 134, 17, 0, 7); g.fill();
          g.fillStyle = '#ffe66b';
          g.beginPath(); g.arc(x, 134, 8, 0, 7); g.fill();
        });
      }
    });
    return once('endm' + kind, () => new T.MeshBasicMaterial({ map }));   // unlit, so the headlights stay bright
  }

  // All obstacle meshes start at z = 0 (the face nearest the runner) and extend towards -Z.
  function coach(group, kind, zStart, len) {
    const l = LIVERY[kind];
    const side = sideMaterial(kind), end = endMaterial(kind), roof = lambert(l.roof);
    const bodyH = TRAIN_HEIGHT - ROOF_PLATE - BODY_BOTTOM;
    add(group, box(TRAIN_WIDTH, bodyH, len - 0.3), [side, side, roof, roof, end, end], 0, BODY_BOTTOM + bodyH / 2, zStart - len / 2);
    // Flat roof plate: its top face is exactly TRAIN_HEIGHT, the height the runner lands on.
    add(group, box(TRAIN_WIDTH, ROOF_PLATE, len - 0.3), roof, 0, TRAIN_HEIGHT - ROOF_PLATE / 2, zStart - len / 2);
    [-len * 0.3, len * 0.3].forEach((dz) => {
      add(group, box(1.7, 0.3, 2), 0x23252b, 0, 0.4, zStart - len / 2 + dz);
      [-0.8, 0.8].forEach((x) => [-0.55, 0.55].forEach((wz) => {
        add(group, cyl(0.26, 0.26, 0.16, 10), 0x14151a, x, 0.3, zStart - len / 2 + dz + wz).rotation.z = Math.PI / 2;
      }));
    });
  }

  const stripes = (key) => textured('stripe' + key, 128, 32, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff7a00';
    for (let x = -32; x < w; x += 40) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 20, h); g.lineTo(x + 44, 0); g.lineTo(x + 24, 0);
      g.fill();
    }
  });

  /** Gold coin: a thick metallic disc with a raised rim and a rupee sign stamped on both faces. */
  const coinMaterials = () => once('coinMats', () => {
    const faceMap = texture('coin', 128, 128, (g) => {
      const grad = g.createRadialGradient(54, 50, 6, 64, 64, 62);
      grad.addColorStop(0, '#fff0a0'); grad.addColorStop(0.6, '#ffc61a'); grad.addColorStop(1, '#d99100');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#a86a00';
      g.lineWidth = 5;
      g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
      g.fillStyle = '#ffe680';
      g.beginPath(); g.arc(64, 64, 46, 0, 7); g.fill();
      label(g, '₹', 64, 70, 76, '#b36b00');
      label(g, '₹', 62, 68, 76, '#ffcf3a');
    });
    const gold = { color: 0xffc928, specular: 0xfff3b0, shininess: 90, emissive: 0x4a2c00 };
    return {
      rim: new T.MeshPhongMaterial(gold),
      face: new T.MeshPhongMaterial(Object.assign({}, gold, { map: faceMap, color: 0xffffff }))
    };
  });

  function icon(text, color) {
    return once('icon' + text, () => new T.SpriteMaterial({
      map: texture('ic' + text, 128, 128, (g) => {
        g.fillStyle = color;
        g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
        g.strokeStyle = '#fff';
        g.lineWidth = 8;
        g.stroke();
        label(g, text, 64, 68, text.length > 2 ? 40 : 62, '#fff');
      })
    }));
  }

  /**
   * The one place a train is built. Starts at z = 0 (the face nearest the runner), extends towards -Z, is
   * TRAIN_WIDTH wide and TRAIN_HEIGHT tall. To use a real .glb coach later, return a model with the same
   * footprint from here; nothing else needs to change.
   */
  function createTrainMesh(type, len) {
    const g = new T.Group();
    const cars = type === 'local' ? 1 : Math.ceil(len / 14);
    for (let i = 0; i < cars; i++) coach(g, type, -i * len / cars, len / cars);
    return g;
  }

  const BUILDERS = {
    icf: (g, len) => g.add(createTrainMesh('icf', len)),
    rajdhani: (g, len) => g.add(createTrainMesh('rajdhani', len)),
    vande: (g, len) => g.add(createTrainMesh('vande', len)),
    local: (g, len) => g.add(createTrainMesh('local', len)),
    ramp: (g, len) => {
      // The top face of the deck follows y = ROOF * (distance / len), the same line game.js uses for the floor.
      const slope = Math.hypot(len, ROOF), tilt = Math.atan2(ROOF, len), thick = 0.18;
      const deck = add(g, box(2.05, thick, slope), 0xb5742f, 0, ROOF / 2 - thick / 2 / Math.cos(tilt), -len / 2);
      deck.rotation.x = tilt;
      for (let i = 1; i < 8; i++) {
        add(g, box(2.05, 0.05, 0.14), 0xffd23f, 0, ROOF * i / 8 + 0.025, -len * i / 8).rotation.x = tilt;
      }
      add(g, box(1.8, ROOF - 0.12, 0.2), 0x5b4a3a, 0, (ROOF - 0.12) / 2, -len + 0.15);
    },
    low: (g) => {
      add(g, box(2.1, 0.34, 0.2), stripes('a'), 0, 0.82, -0.1);
      add(g, box(2.1, 0.2, 0.14), stripes('a'), 0, 0.42, -0.1);
      [-0.95, 0.95].forEach((x) => add(g, box(0.12, 1.05, 0.3), 0x444850, x, 0.52, -0.1));
    },
    high: (g) => {
      add(g, box(2.15, 0.85, 0.2), stripes('b'), 0, 1.85, -0.1);
      add(g, box(1.5, 0.3, 0.22), textured('rollSign', 128, 32, (c, w, h) => {
        c.fillStyle = '#16233f';
        c.fillRect(0, 0, w, h);
        label(c, '▼ ROLL ▼', w / 2, h / 2 + 1, 20, '#fff');
      }), 0, 1.85, -0.08);
      [-1.08, 1.08].forEach((x) => add(g, box(0.1, 2.6, 0.2), 0x444850, x, 1.3, -0.1));
      add(g, box(0.18, 0.18, 0.18), once('lamp', () => new T.MeshBasicMaterial({ color: 0xff3b30 })), -1.08, 2.65, -0.1);
    },
    coin: (g) => {
      const m = coinMaterials();
      const body = add(g, cyl(0.4, 0.4, 0.14, 24), [m.rim, m.face, m.face]);
      body.rotation.x = Math.PI / 2;
      const ring = once('coinRim', () => new T.TorusGeometry(0.385, 0.05, 8, 28));
      [-0.075, 0.075].forEach((z) => add(g, ring, m.rim, 0, 0, z));
      g.scale.setScalar(1.05);
    },
    magnet: (g) => g.add(new T.Sprite(icon('U', '#e5383b'))),
    jetpack: (g) => g.add(new T.Sprite(icon('CHAI', '#a0602a'))),
    sneakers: (g) => g.add(new T.Sprite(icon('👟', '#1f9d55'))),
    double: (g) => g.add(new T.Sprite(icon('2X', '#7b3fe4'))),
    key: (g) => g.add(new T.Sprite(icon('🔑', '#0a9ec7')))
  };

  const pools = {};
  function acquire(type, len) {
    const key = type + ':' + (len || 0);
    const list = pools[key] || (pools[key] = []);
    let obj = list.pop();
    if (!obj) {
      obj = new T.Group();
      obj.userData.poolKey = key;
      BUILDERS[type](obj, len);
    }
    obj.visible = true;
    obj.rotation.set(0, 0, 0);
    obj.scale.setScalar(1);
    return obj;
  }

  function release(obj) {
    obj.visible = false;
    pools[obj.userData.poolKey].push(obj);
  }

  /* ---------- scenery: a fixed set of props that wraps around ---------- */
  const SPAN = 192;
  const movers = [];
  let ground, bed;

  function mover(scene, obj, z) {
    obj.position.z = z;
    scene.add(obj);
    movers.push(obj);
  }

  function pole() {
    const g = new T.Group();
    [-4.9, 4.9].forEach((x) => add(g, box(0.2, 7.2, 0.2), 0x8b929c, x, 3.6, 0));
    add(g, box(10, 0.14, 0.14), 0x8b929c, 0, 7.1, 0);
    [-LANE, 0, LANE].forEach((x) => add(g, box(0.05, 0.9, 0.05), 0x555b66, x, 6.65, 0));
    return g;
  }

  function palm(x) {
    const g = new T.Group();
    add(g, cyl(0.17, 0.3, 4.6, 7), 0x8a6239, 0, 2.3, 0).rotation.z = x > 0 ? -0.08 : 0.08;
    for (let i = 0; i < 6; i++) {
      const leaf = new T.Group();
      leaf.position.set(x > 0 ? 0.18 : -0.18, 4.6, 0);
      leaf.rotation.y = i * Math.PI / 3;
      add(leaf, box(2.1, 0.07, 0.5), i % 2 ? 0x2e9e45 : 0x37b04f, 1.0, -0.2, 0).rotation.z = -0.4;
      g.add(leaf);
    }
    g.position.x = x;
    return g;
  }

  function chaiStall() {
    const g = new T.Group();
    add(g, box(1.6, 1.0, 2.4), 0x8c4a23, 0, 0.5, 0);
    [-1.1, 1.1].forEach((z) => add(g, box(0.1, 1.6, 0.1), 0x5a3418, 0.6, 1.8, z));
    add(g, box(2.1, 0.12, 2.8), 0xd7263d, 0, 2.65, 0);
    const sign = textured('chai', 192, 48, (c, w, h) => {
      c.fillStyle = '#157a43';
      c.fillRect(0, 0, w, h);
      label(c, 'चाय  CHAI ₹10', w / 2, h / 2 + 2, 23, '#fff');
    });
    add(g, box(0.1, 0.55, 2.4), sign, -1.0, 2.35, 0);
    add(g, cyl(0.26, 0.3, 0.5), 0xc0c6cf, -0.3, 1.25, 0.5);
    [-0.5, -0.8].forEach((z) => add(g, cyl(0.1, 0.08, 0.22), 0xf5e6c8, -0.4, 1.11, z));
    return g;
  }

  function station(name, hindi) {
    const g = new T.Group();
    const board = textured('board' + name, 256, 128, (c, w, h) => {
      c.fillStyle = '#ffd400';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#111';
      c.lineWidth = 6;
      c.strokeRect(5, 5, w - 10, h - 10);
      label(c, hindi, w / 2, 38, 30, '#111');
      label(c, name, w / 2, 86, name.length > 10 ? 26 : 34, '#111');
    });
    // The board faces the oncoming runner, angled slightly towards the track.
    const sign = new T.Group();
    add(sign, box(2.8, 1.4, 0.1), [lambert(0x222222), lambert(0x222222), lambert(0x222222), lambert(0x222222), board, board], 0, 2.9, 0);
    [-1.2, 1.2].forEach((x) => add(sign, box(0.1, 2.3, 0.1), 0x333333, x, 1.15, 0));
    sign.position.set(-6.4, 0.7, 0);
    sign.rotation.y = 0.35;
    g.add(sign);
    add(g, box(3.4, 0.7, 20), 0xb9aa92, -6.8, 0.35, -4);
    add(g, box(0.18, 0.04, 20), 0xffd400, -5.18, 0.72, -4);
    add(g, box(3.2, 0.14, 12), 0x9c3d2e, -7.6, 4.2, -9);
    [-4, -14].forEach((z) => add(g, box(0.14, 3.5, 0.14), 0x6b6f78, -7.6, 2.45, z));
    return g;
  }

  function building(x, h, color) {
    const g = new T.Group();
    const windows = textured('win' + color, 64, 128, (c, w, hh) => {
      c.fillStyle = color;
      c.fillRect(0, 0, w, hh);
      c.fillStyle = '#4a5568';
      for (let y = 10; y < hh - 10; y += 22) for (let xx = 7; xx < w - 10; xx += 19) c.fillRect(xx, y, 11, 13);
    });
    add(g, box(3.4, h, 5), windows, 0, h / 2, 0);
    add(g, box(3.6, 0.25, 5.2), 0x7a4b3a, 0, h, 0);
    g.position.x = x;
    return g;
  }

  function build(scene) {
    const gravel = texture('gravel', 128, 128, (g, w, h) => {
      g.fillStyle = '#8d7d6b';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        g.fillStyle = ['#75665a', '#a39482', '#65584c', '#b1a291'][i % 4];
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
    });
    gravel.wrapS = gravel.wrapT = T.RepeatWrapping;
    gravel.repeat.set(3, 70);
    ground = gravel;
    const plane = (w, d, material, y) => {
      const m = add(scene, new T.PlaneGeometry(w, d), material, 0, y, -d / 2 + 20);
      m.rotation.x = -Math.PI / 2;
      return m;
    };
    plane(60, 240, lambert(0xc7a56a), -0.03);
    plane(9.2, 240, new T.MeshLambertMaterial({ map: gravel }), 0);

    const sleepers = texture('sleeper', 64, 64, (g) => {
      g.fillStyle = '#4d3524';
      g.fillRect(2, 0, 60, 26);
    });
    sleepers.wrapS = sleepers.wrapT = T.RepeatWrapping;
    sleepers.repeat.set(1, 200);
    bed = sleepers;
    const sleeperMat = new T.MeshLambertMaterial({ map: sleepers, transparent: true });
    [-LANE, 0, LANE].forEach((x) => {
      plane(1.9, 240, sleeperMat, 0.02).position.x = x;
      [-0.62, 0.62].forEach((dx) => add(scene, box(0.09, 0.12, 240), 0xaeb6c0, x + dx, 0.09, -100));
      add(scene, box(0.025, 0.025, 240), 0x333842, x, 6.2, -100);
    });

    for (let i = 0; i < 8; i++) mover(scene, pole(), -i * SPAN / 8);
    for (let i = 0; i < 12; i++) mover(scene, palm(i % 2 ? 9 + (i % 3) : -11 - (i % 3)), -i * SPAN / 12 - 6);
    for (let i = 0; i < 3; i++) {
      const stall = chaiStall();
      stall.position.x = 6.6;
      mover(scene, stall, -i * SPAN / 3 - 30);
    }
    mover(scene, station('MUMBAI JN', 'मुंबई जं'), -42);
    mover(scene, station('DELHI EXPRESS', 'दिल्ली एक्सप्रेस'), -42 - SPAN / 2);
    const colors = ['#e8a87c', '#7fc8a9', '#f3d27a', '#d98ca6', '#8fb8de'];
    for (let i = 0; i < 16; i++) {
      mover(scene, building((i % 2 ? 1 : -1) * (14 + (i % 3) * 2), 5 + (i * 7) % 6, colors[i % 5]), -Math.floor(i / 2) * SPAN / 8);
    }
  }

  function scroll(distance) {
    ground.offset.y = (ground.offset.y + distance * 70 / 240) % 1;
    bed.offset.y = (bed.offset.y + distance * 200 / 240) % 1;
    for (const m of movers) {
      m.position.z += distance;
      if (m.position.z > 26) m.position.z -= SPAN;
    }
  }

  window.World = { LANE, ROOF, TRAIN_WIDTH, TRAIN_HEIGHT, createTrainMesh, build, scroll, acquire, release };
})();
