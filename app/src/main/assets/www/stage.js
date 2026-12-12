/*
 * Menu stage: the vlog tripod (creators) or police barricade and pillar (Gaitonde).
 * These are scenery only. They scroll away behind the runner at the start and never collide.
 */
(function () {
  'use strict';
  const T = THREE;
  const memo = {};
  const once = (k, f) => memo[k] || (memo[k] = f());
  const mat = (c) => once('m' + c, () => new T.MeshLambertMaterial({ color: c }));
  const glow = (c) => once('g' + c, () => new T.MeshBasicMaterial({ color: c }));
  const cyl = (a, b, h, s) => once(`c${a},${b},${h},${s}`, () => new T.CylinderGeometry(a, b, h, s || 8));
  const box = (w, h, d) => once(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));

  function put(parent, geometry, material, x, y, z) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }

  function sprite(key, w, h, draw, blending) {
    return once('sp' + key, () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      return new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, blending: blending || T.NormalBlending });
    });
  }

  function buildTripod() {
    const g = new T.Group(); // the phone's lens side faces +Z, towards the creator
    const dark = mat(0x23252b);
    [0, 2.094, 4.188].forEach((a) => {
      const arm = new T.Group();
      arm.rotation.y = a;
      const leg = put(arm, cyl(0.022, 0.03, 1.5, 6), dark, 0.3, 0.72, 0);
      leg.rotation.z = 0.4;
      g.add(arm);
    });
    put(g, cyl(0.035, 0.035, 0.55, 8), mat(0x8b929c), 0, 1.68, 0);
    put(g, cyl(0.07, 0.07, 0.08, 10), dark, 0, 1.4, 0);
    put(g, box(0.05, 0.12, 0.05), dark, 0, 1.97, -0.03);

    const phone = new T.Group();
    phone.position.set(0, 2.0, 0);
    g.add(phone);
    put(phone, box(0.19, 0.38, 0.025), mat(0x111317), 0, 0, 0);
    const screen = sprite('rec', 64, 128, (c, w, h) => {
      c.fillStyle = '#0d1b2e';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ff2d2d';
      c.beginPath(); c.arc(14, 14, 6, 0, 7); c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 13px sans-serif';
      c.fillText('REC', 24, 19);
      c.fillStyle = '#ffffff44';
      c.fillRect(8, 44, 48, 60);
    });
    const face = put(phone, new T.PlaneGeometry(0.17, 0.34), new T.MeshBasicMaterial({ map: screen.map, side: T.DoubleSide }), 0, 0, -0.014);
    face.rotation.y = Math.PI;
    put(phone, cyl(0.035, 0.035, 0.03, 12), glow(0x2a2f3a), 0.04, 0.13, 0.025).rotation.x = Math.PI / 2;

    const ring = put(phone, once('ring', () => new T.TorusGeometry(0.3, 0.04, 10, 36)), glow(0xfff4d0), 0, 0.02, 0.03);
    ring.scale.set(1, 1, 1);
    put(phone, once('ring2', () => new T.TorusGeometry(0.3, 0.07, 6, 36)),
      new T.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.25, depthWrite: false }), 0, 0.02, 0.03);
    const halo = new T.Sprite(sprite('halo', 128, 128, (c, w, h) => {
      const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,244,210,0.9)');
      gr.addColorStop(0.5, 'rgba(255,225,160,0.25)');
      gr.addColorStop(1, 'rgba(255,225,160,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
    }, T.AdditiveBlending));
    halo.scale.set(1.5, 1.5, 1);
    halo.position.set(0, 0.02, 0.1);
    phone.add(halo);
    const tag = new T.Sprite(sprite('live', 128, 40, (c, w, h) => {
      c.fillStyle = '#d7263d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.font = 'bold 24px sans-serif';
      c.textAlign = 'center';
      c.fillText('● LIVE', w / 2, 28);
    }));
    tag.scale.set(0.5, 0.16, 1);
    tag.position.set(0, 0.52, 0);
    phone.add(tag);
    return g;
  }

  function buildPillar() {
    const g = new T.Group();
    put(g, box(0.9, 3.4, 0.9), mat(0x8b929c), 0, 1.7, 0);
    put(g, box(0.96, 0.35, 0.96), mat(0xffd23f), 0, 0.5, 0);
    put(g, box(0.96, 0.35, 0.96), mat(0xffd23f), 0, 2.4, 0);
    put(g, box(1.2, 0.2, 1.2), mat(0x5b6068), 0, 3.45, 0);
    return g;
  }

  function buildHandCam() {
    const g = new T.Group();
    put(g, box(0.15, 0.13, 0.26), mat(0x16181d), 0, 0.02, -0.12);
    put(g, cyl(0.055, 0.055, 0.1, 12), mat(0x30343c), 0, 0.02, -0.29).rotation.x = Math.PI / 2;
    put(g, cyl(0.035, 0.035, 0.02, 10), glow(0x6fb8ff), 0, 0.02, -0.35).rotation.x = Math.PI / 2;
    put(g, once('recdot', () => new T.SphereGeometry(0.02, 8, 6)), glow(0xff2d2d), 0.05, 0.09, -0.03);
    return g;
  }

  let vlog, police, bar = null, pillar;

  function build(scene) {
    vlog = buildTripod();
    police = new T.Group();
    pillar = buildPillar();
    pillar.position.set(-1.9, 0, 1.6);
    police.add(pillar);
    vlog.visible = police.visible = false;
    scene.add(vlog, police);
  }

  function clearBarricade() {
    if (bar) { police.remove(bar); window.World.release(bar); bar = null; }
  }

  // Menu camera sits in front of the runner, orbit angle TH. Screen-right and "away from camera"
  // are converted to world x/z so props can be placed by how they look on screen.
  const TH = 2.75;
  const place = (right, away) => {
    // camera at (sinTH, cosTH) looking at the origin: forward f = (-sinTH, -cosTH); right = (-f.z, f.x)
    const fx = -Math.sin(TH), fz = -Math.cos(TH);
    return [right * -fz + away * fx, right * fx + away * fz];
  };

  /** Positions the stage for a character and makes the right props visible. */
  function show(def) {
    clearBarricade();
    vlog.visible = !def.isPolice;
    police.visible = !!def.isPolice;
    police.position.set(0, 0, 0);
    if (!def.isPolice) {
      const [x, z] = place(1.3, -0.5);
      vlog.position.set(x, 0, z);
      // Face between the creator and the menu camera so the glowing ring is seen head-on.
      const len = Math.hypot(x, z);
      const dx = -x / len + Math.sin(TH) * 1.1, dz = -z / len + Math.cos(TH) * 1.1;
      vlog.rotation.y = Math.atan2(dx, dz);
    } else {
      const [px, pz] = place(1.25, 1.0);
      pillar.position.set(px, 0, pz);
      pillar.scale.set(0.65, 1, 0.65);
      bar = window.World.acquire('low', 0);
      const [bx, bz] = place(-1.2, 0.5);
      bar.position.set(bx, 0, bz);
      bar.rotation.y = TH - Math.PI;
      police.add(bar);
    }
  }

  function scroll(step) {
    if (vlog.visible) { vlog.position.z += step; if (vlog.position.z > 18) vlog.visible = false; }
    if (police.visible) {
      police.position.z += step;
      if (police.position.z > 18) { police.visible = false; clearBarricade(); }
    }
  }

  /**
   * Idle camera and character placement. cam: orbit angle th (0 = behind, PI = in front),
   * radius R, height h, look-at point and field of view.
   * hunters: where the chasers stand in the menu scene (the police-mode creators peek out).
   */
  function layout(def) {
    if (!def.isPolice) {
      const [lx, lz] = place(0.65, 0);
      return {
        cam: { th: TH, R: 7.0, h: 2.0, lx, ly: 1.0, lz, fov: 46 },
        player: { yaw: 0.2 },
        hunters: [{ x: -7, z: 3.5, yaw: -1.25 }]
      };
    }
    const spots = [[1.7, 1.5], [1.95, 0.9], [1.45, 2.3], [2.0, 2.2]].map((p) => place(p[0], p[1]));
    const [lx, lz] = place(0.8, 0);
    return {
      cam: { th: TH, R: 7.9, h: 2.0, lx, ly: 1.1, lz, fov: 48 },
      player: { yaw: -0.15 },
      hunters: spots.map((p) => ({ x: p[0], z: p[1], yaw: Math.atan2(p[0], p[1]) }))
    };
  }

  window.Stage = { build, show, scroll, layout, makeHandCam: buildHandCam };
})();
