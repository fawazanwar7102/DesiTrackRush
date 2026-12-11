/* Every sound is synthesised with the Web Audio API. No audio files. */
(function () {
  'use strict';
  let ctx = null, master = null, musicBus = null, noiseBuffer = null;
  let musicTimer = null, step = 0, nextTime = 0, suspended = false, wantMusic = false;

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.28;
    musicBus.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(freq, dur, opts) {
    const o = Object.assign({ type: 'sine', vol: 0.3, at: 0, slide: 0, bus: master }, opts);
    const t = ctx.currentTime + o.at;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(o.bus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, from, to, vol, at, bus) {
    const t = ctx.currentTime + (at || 0);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuffer;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || master);
    src.start(t);
    src.stop(t + dur);
  }

  const effects = {
    click: () => tone(660, 0.07, { type: 'triangle', vol: 0.2 }),
    coin: () => { tone(1320, 0.08, { type: 'square', vol: 0.1 }); tone(1980, 0.16, { type: 'square', vol: 0.09, at: 0.06 }); },
    swipe: () => noise(0.14, 600, 2400, 0.35),
    jump: () => { noise(0.2, 400, 1800, 0.3); tone(260, 0.18, { vol: 0.18, slide: 620 }); },
    roll: () => noise(0.28, 1600, 250, 0.45),
    tick: () => tone(1750, 0.03, { type: 'square', vol: 0.16 }),
    power: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.22, at: i * 0.06 })),
    fanfare: () => {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.6 : 0.16, { type: 'sawtooth', vol: 0.13, at: i * 0.11 }));
      [262, 330, 392].forEach((f) => tone(f, 0.7, { type: 'triangle', vol: 0.14, at: 0.55 }));
    },
    thud: () => { tone(140, 0.4, { vol: 0.8, slide: 35 }); noise(0.25, 900, 80, 0.7); },
    whistle: () => {
      // Two beating high tones give the pea-whistle trill.
      [0, 0.28].forEach((at) => {
        tone(2350, 0.22, { vol: 0.14, at });
        tone(2415, 0.22, { vol: 0.14, at });
      });
    },
    horn: () => [311, 370, 466].forEach((f) => tone(f, 0.9, { type: 'sawtooth', vol: 0.09 }))
  };

  const MELODY = [392, 0, 440, 466, 0, 440, 392, 0, 349, 392, 0, 311, 294, 0, 311, 349,
    392, 0, 466, 523, 0, 466, 440, 0, 392, 440, 466, 440, 392, 0, 0, 0];

  function schedule() {
    while (nextTime < ctx.currentTime + 0.25) {
      const at = nextTime - ctx.currentTime;
      const beat = step % 8;
      if (beat === 0 || beat === 3 || beat === 6) tone(110, 0.18, { vol: 0.7, slide: 55, at, bus: musicBus });
      if (beat === 2 || beat === 7) noise(0.07, 3200, 2000, 0.5, at, musicBus);
      if (step % 2 === 1) noise(0.03, 7000, 7000, 0.2, at, musicBus);
      const note = MELODY[step % MELODY.length];
      if (note) tone(note, 0.2, { type: 'triangle', vol: 0.35, at, bus: musicBus });
      if (step % 16 === 0) tone(98, 1.8, { type: 'sawtooth', vol: 0.1, at, bus: musicBus });
      step++;
      nextTime += 0.14;
    }
  }

  function syncMusic() {
    const should = ctx && wantMusic && !suspended && window.Store.data.music;
    if (should && !musicTimer) {
      nextTime = ctx.currentTime + 0.05;
      musicTimer = setInterval(schedule, 80);
    } else if (!should && musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  window.Sfx = {
    unlock() {
      if (!init()) return;
      if (ctx.state === 'suspended' && !suspended) ctx.resume();
      wantMusic = true;
      syncMusic();
    },
    play(name) {
      if (!ctx || suspended || !window.Store.data.sound) return;
      effects[name]();
    },
    syncMusic,
    suspend() { suspended = true; syncMusic(); if (ctx) ctx.suspend(); },
    resume() { suspended = false; if (ctx) ctx.resume(); syncMusic(); }
  };
})();
