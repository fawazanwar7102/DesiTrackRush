/* Gameplay: movement, spawning, collisions, power-ups and the (reverse) chase. */
(function () {
  'use strict';
  const T = THREE;
  const { LANE, ROOF } = window.World;
  const SEGMENT = 36;
  const FAR = -170;
  const GRAVITY = 34;
  const BOARD_TIME = 15;
  const BOARD_COOLDOWN = 25;
  const DURATIONS = { magnet: 10, jetpack: 7, sneakers: 10, double: 12 };
  const TRAINS = { icf: true, rajdhani: true, vande: true, local: true };
  const PLAYER_RADIUS = 0.5;
  const CRASH_GAP = 0.45;    // a head-on crash stops the runner this far in front of the obstacle face
  const CUT = 0.95;          // start-of-run chase cutscene length (seconds)
  const SWING = 0.9;         // camera swing length for the start and the caught close-up
  const HOLD = 0.5;          // how long the caught close-up is held before the modal slides in
  const STUMBLE_LOOK = 0.85;

  let renderer, scene, camera, player = null, chasers = [], boardMesh, packMesh, handCam = null, baseFov = 70;
  let entities = [];
  const events = {};
  const rand = (n) => Math.floor(Math.random() * n);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const S = { mode: 'idle' }; // idle | running | paused | crashed | over

  function reset() {
    Object.assign(S, {
      time: 0, speed: 16, distance: 0, score: 0, coins: 0, lane: 1, prevLane: 1, x: 0, y: 0, vy: 0,
      grounded: true, roll: 0, rollQueued: false, invincible: 0, intro: 4, danger: 0, whistle: 0,
      timers: { magnet: 0, jetpack: 0, sneakers: 0, double: 0 }, board: 0, boardCooldown: 0,
      spawnZ: -45, segment: 0, history: [], nextPower: 5, crashTime: 0, revives: 0, hornAt: 0,
      cut: CUT, look: 0, detailOn: null
    });
    entities.forEach((e) => window.World.release(e.obj));
    entities = [];
  }

  /* ---------- spawning ---------- */
  function spawn(type, lane, z, opts) {
    const o = Object.assign({ len: 0.2, y: 0, speed: 0 }, opts);
    const obj = window.World.acquire(type, TRAINS[type] || type === 'ramp' ? o.len : 0);
    if (!obj.parent) scene.add(obj);
    const e = { type, lane, x: (lane - 1) * LANE, y: o.y, z, prevZ: z, len: o.len, speed: o.speed, obj };
    obj.position.set(e.x, e.y, e.z);
    entities.push(e);
    return e;
  }

  const trainKind = () => { const r = Math.random(); return r < 0.45 ? 'icf' : r < 0.78 ? 'rajdhani' : 'vande'; };

  function coinLine(lane, z, count, heightAt) {
    for (let i = 0; i < count; i++) spawn('coin', lane, z - i * 2.4, { y: heightAt ? heightAt(i, count) : 1.0 });
  }

  function spawnSegment(z) {
    const n = S.segment++;
    const lanes = ['none', 'none', 'none'];
    const hardness = clamp(S.distance / 1500, 0, 1);
    const order = [0, 1, 2].sort(() => Math.random() - 0.5);
    const count = n < 2 ? 1 : 1 + rand(2) + (Math.random() < 0.3 + hardness * 0.4 ? 1 : 0);

    // An oncoming local needs a lane that stayed clear and no parked trains just ahead of it.
    const recent = S.history.slice(-2);
    let moving = -1;
    if (n > 4 && Math.random() < 0.16) {
      moving = order.find((l) => recent.every((h) => h[l] === 'none' && !h.includes('train') && !h.includes('ramp')));
      if (moving === undefined) moving = -1;
    }

    for (let i = 0; i < count; i++) {
      const lane = order[i];
      if (lane === moving) continue;
      const r = Math.random();
      if (n < 2) lanes[lane] = r < 0.5 ? 'low' : 'high';
      else if (moving >= 0) lanes[lane] = r < 0.5 ? 'low' : 'high';
      else lanes[lane] = r < 0.34 + hardness * 0.15 ? 'train' : r < 0.52 + hardness * 0.12 ? 'ramp' : r < 0.77 ? 'low' : 'high';
    }
    // Never wall off all three lanes.
    if (lanes.every((k) => k === 'train')) lanes[rand(3)] = 'ramp';
    if (moving >= 0) lanes[moving] = 'moving';

    lanes.forEach((kind, lane) => {
      if (kind === 'train') {
        spawn(trainKind(), lane, z, { len: Math.random() < 0.5 ? 11 : 22 });
      } else if (kind === 'ramp') {
        spawn('ramp', lane, z, { len: 8 });
        spawn(trainKind(), lane, z - 8, { len: 14 });
        coinLine(lane, z - 1, 8, (i) => Math.min(ROOF, (1 + i * 2.4) / 8 * ROOF) + 1.0);
      } else if (kind === 'low') {
        spawn('low', lane, z - 10);
        if (Math.random() < 0.6) coinLine(lane, z - 5.2, 5, (i) => 1.0 + Math.sin(i / 4 * Math.PI) * 1.4);
      } else if (kind === 'high') {
        spawn('high', lane, z - 10);
      } else if (kind === 'moving') {
        spawn('local', lane, z, { len: 14, speed: 10 });
      }
    });

    const free = [0, 1, 2].filter((l) => lanes[l] === 'none');
    if (free.length) {
      const lane = free[rand(free.length)];
      if (--S.nextPower <= 0) {
        const roll = Math.random();
        const type = roll < 0.06 ? 'key' : ['magnet', 'jetpack', 'sneakers', 'double'][rand(4)];
        spawn(type, lane, z - 10, { y: 1.3 });
        S.nextPower = 4 + rand(4);
      } else if (Math.random() < 0.75) {
        coinLine(lane, z - 3, 7);
      }
    }
    S.history.push(lanes);
    if (S.history.length > 3) S.history.shift();
  }

  /* ---------- characters ---------- */
  function setCharacters(def) {
    [player, ...chasers].forEach((r) => r && scene.remove(r.root));
    player = window.Runners.create(def);
    // Police player: every creator gives chase. Creator player: the police does.
    const hunters = window.CHARACTERS.filter((c) => !!c.isPolice !== !!def.isPolice);
    const squad = def.isPolice ? hunters : hunters.slice(0, 1);
    chasers = squad.map((c) => {
      const r = window.Runners.create(c, { chaser: true });
      scene.add(r.root);
      return r;
    });
    scene.add(player.root);
    S.police = !!def.isPolice;
    S.detailOn = null;
    S.layout = window.Stage.layout(def);
    player.root.position.set(0, 0, 0);
    player.root.rotation.y = S.layout.player.yaw;
    chasers.forEach((r, i) => {
      const h = S.layout.hunters[i] || S.layout.hunters[0];
      r.root.position.set(h.x, 0, h.z);
      r.root.rotation.y = h.yaw;
    });
    handCam = null;
    const camCarrier = chasers.find((r) => !r.fbx);
    if (def.isPolice && camCarrier) {
      handCam = window.Stage.makeHandCam();
      camCarrier.arms[0].hand.add(handCam);
    }
    window.Stage.show(def);
  }

  function squadOffset(i) {
    if (chasers.length === 1) return [0, 0];
    const spread = [-1.7, -0.6, 0.6, 1.7, -1.1, 1.1];
    return [spread[i % spread.length], (i % 2) * 0.9];
  }

  /* ---------- input ---------- */
  function action(name) {
    if (S.mode !== 'running') return;
    const flying = S.timers.jetpack > 0;
    if (name === 'left' || name === 'right') {
      const next = clamp(S.lane + (name === 'left' ? -1 : 1), 0, 2);
      if (next === S.lane) return;
      S.prevLane = S.lane;
      S.lane = next;
      window.Sfx.play('swipe');
    } else if (name === 'jump' && S.grounded && !flying) {
      S.vy = S.timers.sneakers > 0 ? 17 : 12.5;
      S.grounded = false;
      S.roll = 0;
      S.rollQueued = false;
      window.Sfx.play('jump');
    } else if (name === 'roll' && !flying) {
      if (S.grounded) S.roll = 0.65;
      else { S.vy = -22; S.rollQueued = true; }
      window.Sfx.play('roll');
    } else if (name === 'board' && S.board <= 0 && S.boardCooldown <= 0) {
      S.board = BOARD_TIME;
      window.Sfx.play('power');
      window.Platform.vibrate(30);
      events.toast('Desi Hoverboard shield ON');
    }
  }

  /* ---------- hazards ---------- */
  function clearNearby() {
    entities = entities.filter((e) => {
      const hazard = TRAINS[e.type] || e.type === 'ramp' || e.type === 'low' || e.type === 'high';
      if (hazard && e.z > -55 && e.z - e.len < 14) {
        window.World.release(e.obj);
        return false;
      }
      return true;
    });
  }

  function absorb() {
    S.board = 0;
    S.boardCooldown = BOARD_COOLDOWN;
    S.invincible = 1.5;
    clearNearby();
    window.Sfx.play('thud');
    window.Platform.vibrate(120);
    events.toast('Hoverboard saved you!');
  }

  /** Head-on: slides the world back so the obstacle face stops a clear gap in front of the runner (never inside it). */
  function stopBefore(e) {
    const gap = -(PLAYER_RADIUS + CRASH_GAP);
    if (e && e.z > gap) {
      const back = gap - e.z;
      entities.forEach((o) => { o.z += back; o.prevZ += back; });
      syncEntities();
    }
  }

  function crash(e) {
    if (S.invincible > 0) return;
    if (S.board > 0) { absorb(); return; }
    stopBefore(e);
    S.mode = 'crashed';
    S.crashTime = 0;
    S.look = 0;
    cameraGo('caught', SWING);
    window.Sfx.play('thud');
    window.Sfx.play('whistle');
    window.Platform.vibrate(350);
  }

  function stumble() {
    if (S.invincible > 0) return;
    if (S.board > 0) { absorb(); return; }
    if (S.danger > 0) { crash(null); return; }
    S.danger = 6;
    S.invincible = 0.6;
    S.look = STUMBLE_LOOK;
    window.Sfx.play('thud');
    window.Sfx.play('whistle');
    window.Platform.vibrate(150);
    events.toast(player.def.isPolice ? 'The creators are right behind you!' : 'Police is right behind you!');
  }

  /* ---------- golden sparks when a coin is picked up ---------- */
  const SPARKS = 72;
  const sparks = { pts: null, pos: new Float32Array(SPARKS * 3), vel: new Float32Array(SPARKS * 3), life: new Float32Array(SPARKS), next: 0 };

  function makeSparks() {
    sparks.pos.fill(-999);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(sparks.pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d'), rad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    rad.addColorStop(0, '#fff'); rad.addColorStop(0.4, '#ffd23a'); rad.addColorStop(1, 'rgba(255,170,0,0)');
    g.fillStyle = rad; g.fillRect(0, 0, 32, 32);
    const mat = new T.PointsMaterial({ map: new T.CanvasTexture(c), color: 0xffffff, size: 0.4, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending });
    sparks.pts = new T.Points(geo, mat);
    sparks.pts.frustumCulled = false;
    scene.add(sparks.pts);
  }

  function burst(x, y, z) {
    for (let n = 0; n < 9; n++) {
      const i = sparks.next++ % SPARKS, a = Math.random() * 6.283, sp = 2 + Math.random() * 3;
      sparks.pos.set([x, y, z], i * 3);
      sparks.vel.set([Math.cos(a) * sp, 2 + Math.random() * 3.5, Math.sin(a) * sp * 0.6], i * 3);
      sparks.life[i] = 0.35 + Math.random() * 0.25;
    }
  }

  function updateSparks(dt) {
    if (!sparks.pts) return;
    const p = sparks.pos, v = sparks.vel;
    for (let i = 0; i < SPARKS; i++) {
      if (sparks.life[i] <= 0) continue;
      sparks.life[i] -= dt;
      if (sparks.life[i] <= 0) { p[i * 3 + 1] = -999; continue; }
      v[i * 3 + 1] -= 11 * dt;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt + (S.mode === 'running' ? S.speed * dt : 0);   // drift with the track
    }
    sparks.pts.geometry.attributes.position.needsUpdate = true;
  }

  function collect(e) {
    if (e.type === 'coin') {
      S.coins += 1;
      burst(e.x, e.y, e.z);
      window.Sfx.play('coin');
      return;
    }
    window.Sfx.play('power');
    window.Platform.vibrate(40);
    if (e.type === 'key') {
      window.Store.data.keys++;
      window.Store.save();
      events.toast('+1 Key');
      return;
    }
    S.timers[e.type] = DURATIONS[e.type];
    events.toast({ magnet: 'Coin Magnet!', jetpack: 'Chai-Jetpack!', sneakers: 'Super Sneakers!', double: '2x Multiplier!' }[e.type]);
    if (e.type === 'jetpack') {
      S.roll = 0;
      let lane = S.lane;
      for (let i = 0; i < 55; i++) {
        if (i % 11 === 10) lane = clamp(lane + (Math.random() < 0.5 ? -1 : 1), 0, 2);
        spawn('coin', lane, -14 - i * 2.8, { y: 8.4 });
      }
    }
  }

  /** Moves entities, handles pickups and obstacle hits, and returns the floor height under the runner. */
  function interact(dt) {
    let floor = 0;
    const flying = S.timers.jetpack > 0;
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      if (!e) continue;
      e.prevZ = e.z;
      e.z += (S.speed + e.speed) * dt;
      const dx = Math.abs(S.x - e.x);

      if (e.type === 'coin' && S.timers.magnet > 0 && e.z > -16 && e.z < 2) {
        const k = Math.min(1, dt * 14);
        e.x += (S.x - e.x) * k;
        e.y += (S.y + 1 - e.y) * k;
        e.z += (0 - e.z) * k;
      }

      const pickup = !(TRAINS[e.type] || e.type === 'ramp' || e.type === 'low' || e.type === 'high');
      if (pickup) {
        if (dx < 1.1 && e.z > -0.8 && e.prevZ < 0.8 && Math.abs(e.y - (S.y + 1)) < 1.5) {
          window.World.release(e.obj);
          entities.splice(i, 1);
          collect(e);
          continue;
        }
      } else if (dx < 1.2 && e.z > -0.35 && e.prevZ - e.len < 0.35) {
        const alreadyAlongside = e.prevZ > -0.35;
        if (TRAINS[e.type]) {
          if (S.y >= ROOF - 0.4) floor = Math.max(floor, ROOF);
          else if (!flying && S.invincible <= 0) {
            // Entering from the side only bumps you back; head-on is a crash.
            if (alreadyAlongside && S.lane !== S.prevLane) { S.lane = S.prevLane; stumble(); }
            else crash(e);
          }
        } else if (e.type === 'ramp') {
          const surface = clamp(e.z / e.len, 0, 1) * ROOF;
          if (S.y >= surface - 0.9) floor = Math.max(floor, surface);
          else if (!flying && S.invincible <= 0 && S.lane !== S.prevLane) { S.lane = S.prevLane; stumble(); }
        } else if (!flying && S.invincible <= 0) {
          if (e.type === 'low' && S.y < 0.9) {
            if (S.y > 0.55) stumble(); else crash(e);
          } else if (e.type === 'high' && S.roll <= 0 && S.y < 2.3) {
            crash(e);
          }
        }
        if (S.mode !== 'running') break;
      }

      if (e.z - e.len > 14) {
        window.World.release(e.obj);
        entities.splice(i, 1);
      }
    }
    return floor;
  }

  function syncEntities() {
    for (const e of entities) {
      e.obj.position.set(e.x, e.y, e.z);
      if (e.type === 'coin') e.obj.rotation.y = S.time * 4 + e.z * 0.2;
    }
  }

  /* ---------- update ---------- */
  function update(dt) {
    S.time += dt;
    S.speed = Math.min(34, S.speed + dt * 0.22);
    const step = S.speed * dt;
    S.distance += step;
    S.score += step * (S.timers.double > 0 ? 2 : 1);

    const wasFlying = S.timers.jetpack > 0;
    for (const k of Object.keys(S.timers)) S.timers[k] = Math.max(0, S.timers[k] - dt);
    if (wasFlying && S.timers.jetpack <= 0) { S.invincible = 2.2; S.grounded = false; }
    if (S.board > 0) {
      S.board -= dt;
      if (S.board <= 0) S.boardCooldown = BOARD_COOLDOWN;
    } else {
      S.boardCooldown = Math.max(0, S.boardCooldown - dt);
    }
    for (const k of ['invincible', 'intro', 'danger', 'roll', 'look']) S[k] = Math.max(0, S[k] - dt);

    window.World.scroll(step);
    window.Stage.scroll(step);
    S.cut += dt;
    S.spawnZ += step;
    while (S.spawnZ > FAR) {
      spawnSegment(S.spawnZ);
      S.spawnZ -= SEGMENT;
    }

    S.x += ((S.lane - 1) * LANE - S.x) * Math.min(1, dt * 16);
    if (Math.abs((S.lane - 1) * LANE - S.x) < 0.1) S.prevLane = S.lane;

    const floor = interact(dt);
    if (S.mode !== 'running') return;

    if (S.timers.jetpack > 0) {
      S.y += (7.4 - S.y) * Math.min(1, dt * 5);
      S.vy = 0;
      S.grounded = false;
    } else {
      S.vy -= GRAVITY * dt;
      S.y += S.vy * dt;
      if (S.y <= floor) {
        if (!S.grounded && S.rollQueued) S.roll = 0.65;
        S.rollQueued = false;
        S.y = floor;
        S.vy = 0;
        S.grounded = true;
      } else if (S.y > floor + 0.15) {
        S.grounded = false;
      }
    }

    const train = entities.find((e) => e.speed > 0 && e.z > -75 && e.z < -20);
    if (train && S.time > S.hornAt) {
      window.Sfx.play('horn');
      S.hornAt = S.time + 4;
    }
    if ((S.danger > 0 || S.intro > 0) && S.time > S.whistle) {
      window.Sfx.play('whistle');
      S.whistle = S.time + 2.2;
    }
  }

  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;

  /** 0..1 strength of the over-the-shoulder look during a stumble. */
  function lookEnv() {
    if (S.look <= 0) return 0;
    return Math.max(0, Math.min(1, (STUMBLE_LOOK - S.look) / 0.12, S.look / 0.2));
  }

  function chaseTarget(i) {
    const [ox, oz] = squadOffset(i);
    const close = S.intro > 0 || S.danger > 0;
    // On a stumble the chasers lunge close but swing wide, so the runner's face stays in view.
    if (S.look > 0) {
      const e = lookEnv();
      const wide = chasers.length === 1 ? 1.15 : 0.75;
      const side = ox === 0 ? 1 : Math.sign(ox);
      return [S.x * 0.9 + ox + side * wide * e, lerp(close ? 2.2 : 5.2, 1.9, e) + oz * 0.5];
    }
    return [S.x * 0.9 + ox, (close ? 2.2 : 5.2) + oz];
  }

  function animate(dt, t) {
    updateSparks(dt);
    if (!player) return;
    const idle = S.mode === 'idle';
    const caught = S.mode === 'crashed' || S.mode === 'over';
    const L = S.layout;
    const cutting = S.mode === 'running' && S.cut < CUT;
    const e = cutting ? ease(S.cut / CUT) : 1;

    // The runner.
    player.root.visible = idle || caught || S.invincible <= 0 || Math.floor(t * 12) % 2 === 0;
    player.root.position.set(S.x, S.y, 0);
    player.root.rotation.y = idle ? L.player.yaw : cutting ? L.player.yaw * (1 - e) : 0;
    const flying = S.timers.jetpack > 0;
    let pose;
    let look = 0;
    if (idle) pose = S.police ? 'patrol' : 'talk';
    else if (caught) pose = 'scared';
    else if (flying) pose = 'fly';
    else if (S.roll > 0) pose = 'roll';
    else if (!S.grounded) pose = 'jump';
    else if (S.board > 0) pose = 'board';
    else if (cutting && S.cut < 0.42) { pose = 'startle'; look = Math.sin(Math.PI * S.cut / 0.42); }
    else pose = 'run';
    if (S.look > 0 && !caught) {
      look = Math.max(look, lookEnv());
    }
    player.look = look;
    player.magnet = S.timers.magnet > 0;
    player.speedScale = S.speed / 16;
    window.Runners.animate(player, pose, t, dt);
    player.shadow.visible = S.grounded || idle;

    boardMesh.visible = !idle && S.board > 0;
    boardMesh.position.set(S.x, S.y + 0.14, 0);
    packMesh.visible = flying;
    packMesh.position.set(S.x, S.y + 1.35, 0.55);

    // Far chasers drop their tiny details while running to save draw calls.
    const detail = idle || caught;
    if (S.detailOn !== detail) {
      S.detailOn = detail;
      chasers.forEach((r) => window.Runners.setDetail(r, detail));
    }
    if (handCam) handCam.visible = idle;

    chasers.forEach((r, i) => {
      const p = r.root.position;
      const h = L.hunters[i] || L.hunters[0];
      r.root.visible = !idle || S.police;
      r.look = 0;
      let tx, tz, ty = 0, yaw = 0, k = Math.min(1, dt * 3);
      let cpose = r.def.isPolice ? 'catch' : 'run';
      if (idle) {
        p.set(h.x, 0, h.z);
        r.root.rotation.y = h.yaw;
        window.Runners.animate(r, 'peek', t + i * 0.7, dt);
        return;
      }
      if (caught) {
        cpose = 'cheer';
        k = Math.min(1, dt * 7);
        ty = S.y;
        if (chasers.length === 1) {
          tx = S.x + 1.0;
          tz = 0.6;
          yaw = 0.15;
        } else {
          const a = -1.3 + i * (2.6 / (chasers.length - 1));
          tx = S.x + Math.sin(a) * 1.5;
          tz = Math.cos(a) * 1.5 + 0.5;
          yaw = Math.atan2(tx - S.x, tz) * 0.45;
        }
      } else {
        [tx, tz] = chaseTarget(i);
        if (S.look > 0) cpose = 'catch';
      }
      if (cutting) {
        p.x = lerp(h.x, tx, e);
        p.z = lerp(h.z, tz, e);
        p.y = 0;
        r.root.rotation.y = lerp(h.yaw, 0, e);
      } else {
        p.x += (tx - p.x) * k;
        p.z += (tz - p.z) * k;
        p.y += (ty - p.y) * k;
        r.root.rotation.y += (yaw - r.root.rotation.y) * k;
      }
      r.speedScale = S.speed / 16;
      window.Runners.animate(r, cpose, t + i * 0.17, dt);
    });
  }

  /* ---------- camera: orbit poses blended with a smooth ease ---------- */
  const cam = { to: 'idle', from: null, last: null, t: 1, dur: SWING, chaseX: 0, chaseY: 5.7, side: 1 };

  function poseFor(mode) {
    if (mode === 'idle') {
      const c = S.layout.cam;
      return { th: c.th, R: c.R, h: c.h, lx: c.lx, ly: c.ly, lz: c.lz, fov: c.fov };
    }
    if (mode === 'caught') {
      const squad = chasers.length > 1;
      return {
        th: cam.side * (Math.PI - 0.3), R: squad ? 7.8 : 5.2, h: squad ? 2.6 : 2.3,
        lx: S.x + (squad ? 0 : 0.5), ly: squad ? 1.2 : 1.3, lz: 0.3, fov: squad ? 54 : 50
      };
    }
    const dx = cam.chaseX - S.x;
    return {
      th: Math.atan2(dx, 8), R: Math.hypot(dx, 8), h: cam.chaseY,
      lx: cam.chaseX * 0.8, ly: cam.chaseY - 4.3, lz: -9, fov: baseFov
    };
  }

  function cameraGo(mode, dur) {
    // Swing round the side with the most room, away from the roadside scenery.
    if (mode === 'caught') cam.side = S.x > 0.5 ? -1 : 1;
    cam.from = cam.last;
    cam.to = mode;
    cam.t = cam.from && dur > 0 ? 0 : 1;
    cam.dur = dur || SWING;
  }

  function updateCamera(dt) {
    // Chase camera follows the runner with the same smoothing as before.
    const k = Math.min(1, dt * 6);
    cam.chaseX += (S.x * 0.55 - cam.chaseX) * k;
    cam.chaseY += (5.7 + S.y * 0.75 - lookEnv() * 1.3 - cam.chaseY) * k;

    cam.t = Math.min(1, cam.t + dt / cam.dur);
    const to = poseFor(cam.to);
    let pose = to;
    if (cam.t < 1 && cam.from) {
      const e = ease(cam.t), f = cam.from;
      // Take the short way round, and pull in mid-swing so the camera never cuts through roadside props.
      let fth = f.th;
      if (to.th - fth > Math.PI) fth += 2 * Math.PI; else if (to.th - fth < -Math.PI) fth -= 2 * Math.PI;
      pose = {
        th: lerp(fth, to.th, e), R: lerp(f.R, to.R, e) * (1 - 0.35 * Math.sin(Math.PI * e)), h: lerp(f.h, to.h, e),
        lx: lerp(f.lx, to.lx, e), ly: lerp(f.ly, to.ly, e), lz: lerp(f.lz, to.lz, e), fov: lerp(f.fov, to.fov, e)
      };
    }
    cam.last = pose;
    camera.position.set(S.x + pose.R * Math.sin(pose.th), pose.h, pose.R * Math.cos(pose.th));
    camera.lookAt(pose.lx, pose.ly, pose.lz);
    if (Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
  }

  let last = 0, clock = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    advance(dt);
    renderer.render(scene, camera);
  }

  function advance(dt) {
    if (S.mode === 'paused' || !player) return;
    clock += dt;
    if (S.mode === 'running') {
      update(dt);
      events.hud(S);
    } else if (S.mode === 'crashed') {
      S.crashTime += dt;
      S.y += (0 - S.y) * Math.min(1, dt * 8);
      if (S.crashTime > SWING + HOLD) {
        S.mode = 'over';
        events.caught(S);
      }
    }
    syncEntities();
    animate(dt, clock);
    updateCamera(dt);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Keep all three lanes on screen on tall, narrow phones.
    baseFov = clamp(2 * Math.atan(Math.tan(22 * Math.PI / 180) / camera.aspect) * 180 / Math.PI, 55, 84);
    camera.updateProjectionMatrix();
  }

  function init(canvas, handlers) {
    Object.assign(events, handlers);
    renderer = new T.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    scene = new T.Scene();
    scene.background = new T.Color(0x9fd6f5);
    scene.fog = new T.Fog(0xbfe0f0, 60, 165);
    camera = new T.PerspectiveCamera(70, 1, 0.1, 220);
    camera.position.set(0, 5.7, 8);
    scene.add(new T.HemisphereLight(0xfff6e0, 0x7a6a55, 0.85));
    const sun = new T.DirectionalLight(0xffffff, 0.55);
    sun.position.set(6, 12, 8);
    scene.add(sun);
    // Soft light from the front so faces are lit in the menu and caught close-ups.
    // The light rides on the camera, so whichever side the camera looks from, faces stay bright.
    const fill = new T.DirectionalLight(0xffffff, 0.42);
    fill.position.set(0.6, 1.2, 2);
    fill.target.position.set(0, 0, -10);
    camera.add(fill);
    camera.add(fill.target);
    scene.add(camera);
    window.World.build(scene);
    window.Stage.build(scene);
    makeSparks();

    boardMesh = new T.Group();
    boardMesh.add(new T.Mesh(new T.BoxGeometry(1.1, 0.12, 1.7), new T.MeshLambertMaterial({ color: 0xff8f1f })));
    const glow = new T.Mesh(new T.BoxGeometry(0.8, 0.08, 1.4), new T.MeshBasicMaterial({ color: 0x22e0c0 }));
    glow.position.y = -0.1;
    boardMesh.add(glow);
    scene.add(boardMesh);
    packMesh = new T.Group();
    [-0.22, 0.22].forEach((x) => {
      const kettle = new T.Mesh(new T.CylinderGeometry(0.18, 0.2, 0.6, 12), new T.MeshLambertMaterial({ color: 0xc9ced6 }));
      kettle.position.x = x;
      const flame = new T.Mesh(new T.ConeGeometry(0.14, 0.55, 10), new T.MeshBasicMaterial({ color: 0xff9f1c }));
      flame.position.set(x, -0.56, 0);
      flame.rotation.x = Math.PI;
      packMesh.add(kettle, flame);
    });
    scene.add(packMesh);

    reset();
    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
  }

  window.Game = {
    init,
    action,
    state: S,
    BOARD_TIME,
    /** Begins a run with the chase cutscene: the camera swoops from the menu view to behind the runner. */
    start(def) {
      reset();
      setCharacters(def);
      S.characterId = def.id;
      S.banked = false;
      S.idleId = null;
      S.cut = 0;
      S.mode = 'running';
      cam.last = null;
      cam.chaseX = 0;
      cam.chaseY = 5.7;
      cam.to = 'idle';
      cam.t = 1;
      updateCamera(0.0001);
      cameraGo('chase', SWING);
    },
    pause() { if (S.mode === 'running') { S.mode = 'paused'; return true; } return false; },
    resume() { if (S.mode === 'paused') S.mode = 'running'; },
    revive() {
      clearNearby();
      S.revives++;
      S.invincible = 3;
      S.danger = 0;
      S.intro = 0;
      S.roll = 0;
      S.y = S.vy = 0;
      S.grounded = true;
      S.x = (S.lane - 1) * LANE;
      S.prevLane = S.lane;
      S.look = 0;
      S.cut = CUT;
      chasers.forEach((r) => { r.root.position.set(S.x * 0.9, 0, 6); r.root.rotation.y = 0; });
      S.mode = 'running';
      cameraGo('chase', SWING);
    },
    /** Menu scene: the selected character on the track, with the camera in front. */
    idle(def, force) {
      if (!force && S.mode === 'idle' && S.idleId === def.id) return;
      const first = !cam.last;
      reset();
      setCharacters(def);
      S.idleId = def.id;
      S.mode = 'idle';
      cameraGo('idle', first ? 0 : SWING);
    },
    /* Test hooks: step the simulation without waiting for animation frames. */
    debug: { advance, crash, stumble, cam: () => cam,  entities: () => entities, spawn, chasers: () => chasers.map((r) => r.def.id) }
  };
})();
