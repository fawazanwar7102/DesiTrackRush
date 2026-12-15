/* Screens, shop, daily coins, spin wheel, revive and game-over flow. */
(function () {
  'use strict';
  const { Store, Platform, Sfx, Game, CharacterArt } = window;
  const $ = (id) => document.getElementById(id);
  const all = (sel) => Array.from(document.querySelectorAll(sel));
  const PRIZES = [10, 20, 30, 40, 50, 65, 80, 100];
  const MAX_REVIVES = 3;
  const SCREENS = ['loading', 'menu', 'shop', 'vs', 'hud', 'pause', 'revive', 'over', 'spin'];

  let screen = 'loading';
  let vsTimer = 0, reviveTimer = 0, reviveLeft = 0, toastTimer = 0, hudAt = 0;
  let spinning = false, wheelAngle = 0;
  let previewDef = null, idleToken = 0, starting = false;
  const ML = window.ModelCharacterLoader;

  /* ---------- 3D models load on demand: the character on screen plus whoever chases it ---------- */
  function modelIds(def) {
    const chasers = def.isPolice
      ? window.CHARACTERS.filter((c) => !c.isPolice && (!ML || ML.canChase(c.id))).map((c) => c.id)
      : window.CHARACTERS.filter((c) => c.isPolice).map((c) => c.id);
    return [def.id].concat(chasers);
  }

  /** Resolves once the FBX files for def (and its chasers) are in memory, showing a small pill if it takes a moment. */
  async function loadModels(def) {
    if (!ML) return;
    const ids = modelIds(def);
    if (!ids.every((id) => ML.has(id) || ML.failed(id))) {
      $('modelLoading').classList.remove('hidden');
      try { await ML.ensure(ids); } catch (e) { console.warn(e); }
      $('modelLoading').classList.add('hidden');
    }
    ML.trim(ids);
  }

  async function showIdle(def) {
    const token = ++idleToken;
    await loadModels(def);
    if (token === idleToken && screen === 'menu') Game.idle(def);
  }
  const img = (id) => CharacterArt.images[id];

  function show(name) {
    screen = name;
    const visible = new Set([name]);
    if (name === 'pause' || name === 'revive') visible.add('hud');
    if (name === 'spin') visible.add('menu');
    SCREENS.forEach((s) => $(s).classList.toggle('hidden', !visible.has(s)));
    $('topbar').classList.toggle('hidden', !['menu', 'shop', 'spin'].includes(name));
    $('menu').classList.toggle('previewing', name === 'menu' && !!previewDef);
    if (name === 'menu') showIdle(previewDef || Store.selected());
    else if (name !== 'spin') idleToken++;
    Platform.banner(['menu', 'shop', 'over', 'spin'].includes(name));
    refresh();
  }

  /* ---------- shared widgets ---------- */
  function duration(ms) {
    const total = Math.ceil(ms / 1000);
    const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, s = total % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
  }

  function refresh() {
    const d = Store.data;
    for (const el of all('[data-bind]')) el.textContent = d[el.dataset.bind];
    for (const el of all('[data-toggle]')) el.classList.toggle('off', !d[el.dataset.toggle]);
    const owned = Platform.isAdFree();
    document.body.classList.toggle('adfreeOwned', owned);
    document.querySelector('.testreset').classList.toggle('hidden', !(owned && Platform.isTestMode()));

    const wait = d.dailyReadyAt - Date.now();
    for (const el of all('[data-daily]')) {
      el.textContent = wait > 0 ? `⏳ Daily coins in ${duration(wait)}` : '📺 Daily 100 Coins';
      el.parentElement.disabled = wait > 0;
    }

    const hero = Store.selected();
    if (img(hero.id)) {
      if ($('heroImg').dataset.id !== hero.id) {
        $('heroImg').dataset.id = hero.id;
        $('heroImg').src = img(hero.id).full;
      }
      const left = !hero.free && !owned ? ` • ${duration(Store.timeLeft(hero))} left` : '';
      $('heroName').textContent = hero.name;
      $('heroTag').textContent = hero.tagline + left;
    }
  }

  function toast(text) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1500);
  }

  /** Browser-only stand-in for the native ad and purchase dialogs. */
  function simulate(text, okLabel, done) {
    $('simText').textContent = text;
    $('simOk').textContent = okLabel;
    $('sim').classList.remove('hidden');
    const finish = (ok) => { $('sim').classList.add('hidden'); done(ok); };
    $('simOk').onclick = () => finish(true);
    $('simCancel').onclick = () => finish(false);
  }

  /* ---------- shop ---------- */
  function button(label, cls, onClick, disabled) {
    const b = document.createElement('button');
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.disabled = !!disabled;
    b.onclick = () => { Sfx.play('click'); onClick(); };
    return b;
  }

  function renderShop() {
    const grid = $('cards');
    const scroll = grid.scrollTop;
    grid.textContent = '';
    for (const def of window.CHARACTERS) {
      const unlocked = Store.isUnlocked(def);
      const selected = Store.data.selected === def.id;
      const card = document.createElement('div');
      card.className = 'card' + (selected ? ' selected' : '');
      card.dataset.id = def.id;
      card.innerHTML = '<img alt=""><h3></h3><div class="tag"></div>';
      card.querySelector('img').src = img(def.id).full;
      card.querySelector('h3').textContent = (def.isPolice ? '👮 ' : '') + def.name;
      const tag = card.querySelector('.tag');
      tag.classList.toggle('on', unlocked);
      if (def.free) tag.textContent = 'FREE • Yours forever';
      else if (Platform.isAdFree()) tag.textContent = 'Unlocked forever';
      else if (unlocked) { tag.textContent = `Unlocked • ${duration(Store.timeLeft(def))} left`; tag.dataset.countdown = def.id; }
      else tag.textContent = '🔒 Locked';

      card.appendChild(button('👁 View in 3D', 'blue', () => { previewDef = def; show('menu'); $('previewName').textContent = def.name + (unlocked ? '' : ' (locked)'); }));
      if (unlocked) {
        card.appendChild(button(selected ? '✓ Selected' : 'Select', 'blue', () => {
          Store.data.selected = def.id;
          Store.save();
          renderShop();
        }, selected));
      } else {
        card.appendChild(button('📺 Watch Ad (Unlock 24h)', 'green', async () => {
          if (await Platform.rewarded()) {
            Store.unlockFor24h(def);
            Sfx.play('fanfare');
            renderShop();
            refresh();
          }
        }));
        card.appendChild(button(`🪙 ${Store.UNLOCK_COST} Coins (Unlock 24h)`, 'purple', () => {
          if (Store.buyUnlock(def)) { Sfx.play('fanfare'); renderShop(); refresh(); }
          else alertBox(`You need ${Store.UNLOCK_COST - Store.data.coins} more coins.`);
        }));
      }
      grid.appendChild(card);
    }
    for (let i = 0; i < 2; i++) {
      const card = document.createElement('div');
      card.className = 'card mystery';
      card.innerHTML = `<svg viewBox="0 0 100 150"><g fill="#0a1128"><circle cx="50" cy="34" r="22"/><path d="M24 62h52l8 44H70l-4 40H52l-2-30-2 30H34l-4-40H16z"/></g>
        <text x="50" y="98" font-size="40" font-weight="900" text-anchor="middle" fill="#ffd23f">?</text></svg>
        <h3>More Characters Coming Soon!</h3><div class="tag">LOCKED • STAY TUNED</div>`;
      grid.appendChild(card);
    }
    grid.scrollTop = scroll;
  }

  function alertBox(text) {
    const note = document.createElement('div');
    note.textContent = text;
    note.style.cssText = 'position:fixed;z-index:30;left:10%;right:10%;top:45%;background:#000e;border-radius:12px;padding:14px;text-align:center;font-weight:700';
    document.body.appendChild(note);
    setTimeout(() => note.remove(), 1600);
  }

  /* ---------- run flow ---------- */
  const hunters = (def) => {
    const list = window.CHARACTERS.filter((c) => !!c.isPolice !== !!def.isPolice);
    return def.isPolice ? list : list.slice(0, 1);
  };

  function fillImages(container, defs, key, cls) {
    container.textContent = '';
    for (const def of defs) {
      const el = document.createElement('img');
      el.src = img(def.id)[key];
      el.alt = def.name;
      if (cls) el.className = cls;
      el.dataset.id = def.id;
      container.appendChild(el);
    }
  }

  async function startRun() {
    if (starting) return;
    starting = true;
    previewDef = null;
    Store.refresh();
    const def = Store.selected();
    try { await loadModels(def); } finally { starting = false; }
    const chase = hunters(def);
    $('vsTitle').textContent = def.isPolice ? 'REVERSE CHASE!' : 'CATCH ME IF YOU CAN!';
    $('vsPlayer').src = img(def.id).full;
    $('vsPlayerName').textContent = def.name;
    fillImages($('vsChasers'), chase, 'full');
    $('vsChasers').classList.toggle('squad', chase.length > 1);
    $('vsChaserName').textContent = chase.length > 1 ? 'The Creator Squad' : chase[0].name;
    $('hudAvatar').src = img(def.id).head;
    fillImages($('hudChasers'), chase, 'head');
    // The chase cutscene plays straight away; the VS banner just flashes over its first moments.
    Game.start(def);
    show('hud');
    $('vs').classList.remove('hidden');
    clearTimeout(vsTimer);
    vsTimer = setTimeout(() => $('vs').classList.add('hidden'), 1800);
    Sfx.play('whistle');
  }

  function hud(s) {
    const now = performance.now();
    if (now - hudAt < 90) return;
    hudAt = now;
    $('hudScore').textContent = Math.floor(s.score);
    $('hudCoins').textContent = s.coins;
    $('hudDanger').classList.toggle('on', s.danger > 0 || s.intro > 0);
    const names = { magnet: '🧲 Magnet', jetpack: '☕ Chai-Jetpack', sneakers: '👟 Sneakers', double: '✖️2 Score' };
    const full = { magnet: 10, jetpack: 7, sneakers: 10, double: 12 };
    let html = '';
    for (const k of Object.keys(names)) {
      if (s.timers[k] > 0) html += `<div class="power">${names[k]}<i style="width:${100 * s.timers[k] / full[k]}%"></i></div>`;
    }
    if (s.board > 0) html += `<div class="power">🛹 Shield<i style="width:${100 * s.board / Game.BOARD_TIME}%"></i></div>`;
    $('hudPowers').innerHTML = html;
    $('hudBoard').disabled = s.board > 0 || s.boardCooldown > 0;
    $('hudBoard').querySelector('small').textContent = s.boardCooldown > 0 ? Math.ceil(s.boardCooldown) + 's' : '';
  }

  /* ---------- revive and game over ---------- */
  function caught(s) {
    if (s.revives >= MAX_REVIVES) { gameOver(); return; }
    show('revive');
    reviveLeft = 5;
    document.querySelector('[data-act="reviveKey"]').disabled = Store.data.keys < 1;
    countdown();
  }

  function countdown() {
    clearInterval(reviveTimer);
    $('reviveCount').textContent = reviveLeft;
    reviveTimer = setInterval(() => {
      $('reviveCount').textContent = --reviveLeft;
      Sfx.play('tick');
      if (reviveLeft <= 0) gameOver();
    }, 1000);
  }

  function revive() {
    clearInterval(reviveTimer);
    Game.revive();
    Sfx.play('power');
    show('hud');
  }

  /** Adds the run's coins and score to the save exactly once. */
  function bank() {
    const s = Game.state;
    if (s.banked) return;
    s.banked = true;
    Store.data.coins += s.coins;
    Store.data.best = Math.max(Store.data.best, Math.floor(s.score));
    Store.save();
  }

  function gameOver() {
    clearInterval(reviveTimer);
    bank();
    Store.data.gameOvers++;
    Store.save();
    const def = Store.character(Game.state.characterId) || Store.selected();
    const chase = hunters(def);
    $('overScore').textContent = Math.floor(Game.state.score);
    $('overCoins').textContent = Game.state.coins;
    $('overLine').textContent = def.isPolice ? 'The Creator Squad caught Gaitonde!' : `${chase[0].name} caught ${def.name}!`;
    // The runner stands in the middle with the catchers around them.
    const half = Math.ceil(chase.length / 2);
    const lineup = chase.length > 1 ? [...chase.slice(0, half), def, ...chase.slice(half)] : [def, chase[0]];
    fillImages($('overScene'), lineup, 'full', 'hunter');
    $('overScene').querySelector(`[data-id="${def.id}"]`).className = 'victim';
    show('over');
    if (Store.data.gameOvers % 2 === 0) Platform.interstitial();
  }

  /* ---------- spin wheel ---------- */
  function drawWheel() {
    const g = $('wheel').getContext('2d');
    const colors = ['#ff9933', '#1d4e9e', '#13a05a', '#d7263d', '#7b3fe4', '#0a9ec7', '#e5a100', '#d9488b'];
    const slice = Math.PI * 2 / PRIZES.length;
    g.translate(300, 300);
    PRIZES.forEach((prize, i) => {
      const a = i * slice - Math.PI / 2;
      g.fillStyle = colors[i];
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 296, a, a + slice);
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 6;
      g.stroke();
      g.save();
      g.rotate(i * slice + slice / 2);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = '900 54px sans-serif';
      g.fillText(prize, 0, -205);
      g.font = '700 28px sans-serif';
      g.fillText('COINS', 0, -166);
      g.restore();
    });
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.arc(0, 0, 52, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7a4a00';
    g.font = '900 56px sans-serif';
    g.textAlign = 'center';
    g.fillText('₹', 0, 20);
  }

  async function doSpin() {
    if (spinning) return;
    spinning = true;
    $('spinBtn').disabled = $('spinClose').disabled = true;
    if (!(await Platform.rewarded())) {
      spinning = false;
      $('spinBtn').disabled = $('spinClose').disabled = false;
      return;
    }
    const index = Math.floor(Math.random() * PRIZES.length);
    // Credit now so the prize survives the app being closed mid-spin.
    Store.data.coins += PRIZES[index];
    Store.save();
    $('spinResult').textContent = 'Spinning…';
    const slice = 360 / PRIZES.length;
    const target = 360 - (index * slice + slice / 2) + (Math.random() - 0.5) * slice * 0.6;
    const from = wheelAngle;
    const to = from + 360 * 6 + ((target - from) % 360 + 360) % 360;
    const began = performance.now();
    let lastTick = Math.floor(from / slice);
    const step = (now) => {
      const p = Math.max(0, Math.min(1, (now - began) / 4200));
      wheelAngle = from + (to - from) * (1 - Math.pow(1 - p, 3.4));
      $('wheel').style.transform = `rotate(${wheelAngle}deg)`;
      const tick = Math.floor(wheelAngle / slice);
      if (tick !== lastTick) { lastTick = tick; Sfx.play('tick'); }
      if (p < 1) { requestAnimationFrame(step); return; }
      spinning = false;
      $('spinBtn').disabled = $('spinClose').disabled = false;
      $('spinResult').textContent = `You won ${PRIZES[index]} coins!`;
      Sfx.play('fanfare');
      Platform.vibrate(120);
      refresh();
    };
    requestAnimationFrame(step);
  }

  /* ---------- actions ---------- */
  const actions = {
    play: startRun,
    again: startRun,
    shop() { renderShop(); show('shop'); },
    menu() { previewDef = null; Store.refresh(); show('menu'); },
    endPreview() { previewDef = null; renderShop(); show('shop'); },
    buy: () => Platform.purchaseAdFree(),
    resetbuy: () => Platform.resetTestPurchase(),
    async daily() {
      if (Date.now() < Store.data.dailyReadyAt) return;
      if (await Platform.rewarded()) {
        Store.data.coins += 100;
        Store.data.dailyReadyAt = Date.now() + Store.DAY;
        Store.save();
        Sfx.play('fanfare');
        alertBox('+100 Coins!');
        refresh();
      }
    },
    spin() { $('spinResult').textContent = 'Win 10 to 100 coins!'; show('spin'); },
    doSpin,
    closeSpin() { if (!spinning) show('menu'); },
    pause() { if (Game.pause()) show('pause'); },
    resume() { Game.resume(); show('hud'); },
    quit() { bank(); actions.menu(); },
    async reviveAd() {
      clearInterval(reviveTimer);
      const earned = await Platform.rewarded();
      if (screen !== 'revive') return;
      if (earned) revive(); else countdown();
    },
    reviveKey() {
      if (Store.data.keys < 1) return;
      Store.data.keys--;
      Store.save();
      revive();
    },
    giveUp: gameOver
  };

  function bindInput() {
    document.addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-toggle]');
      if (toggle) {
        const key = toggle.dataset.toggle;
        Store.data[key] = !Store.data[key];
        Store.save();
        Sfx.syncMusic();
        if (key === 'vibration') Platform.vibrate(40);
        refresh();
        return;
      }
      const el = e.target.closest('[data-act]');
      if (el && !el.disabled) { Sfx.play('click'); actions[el.dataset.act](); }
    });
    document.addEventListener('pointerdown', () => Sfx.unlock());
    $('hudBoard').addEventListener('click', () => Game.action('board'));

    // Swipes fire as soon as the finger travels far enough, not on release.
    let start = null, used = false, lastTap = 0;
    window.addEventListener('pointerdown', (e) => {
      if (screen !== 'hud' || e.target.closest('button')) return;
      start = { x: e.clientX, y: e.clientY };
      used = false;
    });
    window.addEventListener('pointermove', (e) => {
      if (!start || used) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      used = true;
      Game.action(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'jump' : 'roll'));
    });
    window.addEventListener('pointerup', () => {
      if (start && !used) {
        const now = performance.now();
        if (now - lastTap < 300) { Game.action('board'); lastTap = 0; }
        else lastTap = now;
      }
      start = null;
    });
    window.addEventListener('pointercancel', () => { start = null; });

    const keys = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump',
      ArrowDown: 'roll', KeyS: 'roll', Space: 'board' };
    window.addEventListener('keydown', (e) => {
      Sfx.unlock();
      if (e.code === 'Escape' || e.code === 'KeyP') { window.onBackButton(); return; }
      if (keys[e.code]) { e.preventDefault(); Game.action(keys[e.code]); }
    });
  }

  /** Android back button. Returns false only when the app should close. */
  window.onBackButton = () => {
    if (screen === 'hud') actions.pause();
    else if (screen === 'pause') actions.resume();
    else if (screen === 'shop' || screen === 'over') actions.menu();
    else if (screen === 'spin') actions.closeSpin();
    else return screen !== 'menu';
    return true;
  };
  window.onAppPause = () => { if (screen === 'hud') actions.pause(); Sfx.suspend(); };
  window.onAppResume = () => { Sfx.resume(); if (screen !== 'loading') { Store.refresh(); refresh(); } };
  document.addEventListener('visibilitychange', () => (document.hidden ? window.onAppPause() : window.onAppResume()));

  Platform.onAdFreeChanged = (owned) => {
    Store.refresh();
    if (screen === 'shop') renderShop();
    show(screen);
    if (owned) { Sfx.play('fanfare'); alertBox('Ad-Free unlocked. Thank you!'); }
  };

  // Live countdowns and automatic re-locking.
  setInterval(() => {
    if (screen === 'loading') return;
    const changed = ['menu', 'shop', 'spin'].includes(screen) && !spinning && Store.refresh();
    if (screen === 'shop') {
      if (changed) renderShop();
      else for (const tag of all('[data-countdown]')) {
        tag.textContent = `Unlocked • ${duration(Store.timeLeft(Store.character(tag.dataset.countdown)))} left`;
      }
    }
    if (!spinning) refresh();
  }, 1000);

  window.UI = { simulate };

  (async function boot() {
    Store.load();
    bindInput();
    try {
      Game.init($('game'), { hud, caught, toast });
    } catch (e) {
      console.error(e);
      $('loading').innerHTML = '<p>This device could not start 3D graphics (WebGL).</p>';
      return;
    }
    drawWheel();
    await CharacterArt.loadAll((p) => { $('loadBar').style.width = p * 50 + '%'; });
    // Only the selected character (and its chasers) load now; the rest load when picked or previewed.
    try { await loadModels(Store.selected()); } catch (e) { console.warn('FBX characters unavailable, using procedural runners', e); }
    $('loadBar').style.width = '100%';
    show('menu');
  })();
})();
