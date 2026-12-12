/* Character PNG loading: white-background removal, head crop and SVG fallback. */
(function () {
  'use strict';

  function isBackground(d, i) {
    return d[i + 3] < 10 || (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240);
  }

  // Clears near-white pixels connected to the image edges (plus any listed holes).
  // Whites enclosed by the artwork (shirts, sneakers, pocket square) are untouched.
  function floodFill(data, w, h, holes) {
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let top = 0;
    const push = (p) => {
      if (!seen[p] && isBackground(data, p * 4)) { seen[p] = 1; stack[top++] = p; }
    };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    (holes || []).forEach(([hx, hy]) => push(Math.floor(hy * h) * w + Math.floor(hx * w)));
    while (top > 0) {
      const p = stack[--top];
      const x = p % w;
      data[p * 4 + 3] = 0;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (p >= w) push(p - w);
      if (p < w * (h - 1)) push(p + w);
    }
    // Soften the light fringe left around the cut.
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (seen[p]) continue;
        if (!(seen[p - 1] || seen[p + 1] || seen[p - w] || seen[p + w])) continue;
        const i = p * 4;
        const light = Math.min(data[i], data[i + 1], data[i + 2]);
        if (light > 200) data[i + 3] = Math.min(data[i + 3], Math.round((255 - light) * 4.6));
      }
    }
  }

  function alreadyCutOut(data, w, h) {
    return [0, w - 1, (h - 1) * w, h * w - 1].filter((p) => data[p * 4 + 3] < 10).length >= 3;
  }

  function bounds(data, w, h, fromY, toY) {
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = fromY; y < toY; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 40) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return x1 >= x0 ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : { x: 0, y: 0, w, h };
  }

  function crop(source, box, outW, outH) {
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    c.getContext('2d').drawImage(source, box.x, box.y, box.w, box.h, 0, 0, outW, outH);
    return c.toDataURL('image/png');
  }

  /** Square face crop (hairline to chin) with a soft oval edge, used as the 3D head's face. */
  function faceCanvas(source, x, y, side) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.drawImage(source, x, y, side, side, 0, 0, 256, 256);
    g.globalCompositeOperation = 'destination-in';
    g.save();
    g.translate(128, 128);
    g.scale(0.92, 1);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 128);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.8, '#fff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(-140, -140, 280, 280);
    g.restore();
    return c;
  }

  /** Returns { full, head, face }: data URLs for the portraits and a canvas for the 3D face. */
  function processCharacterImage(img, holes) {
    const c = document.createElement('canvas');
    const w = c.width = img.naturalWidth;
    const h = c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h);
    if (!alreadyCutOut(pixels.data, w, h)) {
      floodFill(pixels.data, w, h, holes);
      ctx.putImageData(pixels, 0, 0);
    }
    const body = bounds(pixels.data, w, h, 0, h);
    const outH = Math.min(900, body.h);
    const full = crop(c, body, Math.round(body.w * outH / body.h), outH);

    // Head badge: a square around the top of the figure.
    const side = Math.round(body.h * 0.22);
    const crown = bounds(pixels.data, w, h, body.y, body.y + Math.round(body.h * 0.1));
    const cx = crown.x + crown.w / 2;
    const head = crop(c, { x: cx - side / 2, y: body.y, w: side, h: side }, 220, 220);
    const fs = Math.round(body.h * 0.13);
    const face = faceCanvas(c, Math.round(cx - fs / 2), body.y + Math.round(body.h * 0.012), fs);
    return { full, head, face };
  }

  const hex = (n) => '#' + n.toString(16).padStart(6, '0');

  function fallbackSvg(def) {
    const m = def.model;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320" width="200" height="320">
      <rect x="66" y="196" width="28" height="96" rx="10" fill="${hex(m.pants)}"/>
      <rect x="106" y="196" width="28" height="96" rx="10" fill="${hex(m.pants)}"/>
      <ellipse cx="76" cy="298" rx="26" ry="14" fill="${hex(m.shoes)}"/>
      <ellipse cx="124" cy="298" rx="26" ry="14" fill="${hex(m.shoes)}"/>
      <rect x="52" y="112" width="96" height="100" rx="28" fill="${hex(m.topColor)}"/>
      <circle cx="100" cy="66" r="50" fill="${hex(m.skin)}"/>
      <path d="M50 62Q55 6 106 12Q152 16 150 62Q125 36 50 62Z" fill="${hex(m.hairColor)}"/>
      <circle cx="82" cy="68" r="6" fill="#222"/><circle cx="118" cy="68" r="6" fill="#222"/>
      <path d="M80 90Q100 104 120 90" stroke="#222" stroke-width="5" fill="none"/>
      <text x="100" y="170" font-size="18" font-weight="bold" text-anchor="middle" fill="#fff">${def.name.split(' ')[0]}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // Android assets are case sensitive, so also try the other capitalisation.
  function candidates(path) {
    const cut = path.lastIndexOf('/') + 1;
    const dir = path.slice(0, cut), file = path.slice(cut);
    return [...new Set([path, dir + file.toLowerCase(), dir + file[0].toUpperCase() + file.slice(1)])];
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('missing ' + src));
      img.src = src;
    });
  }

  async function loadCharacter(def) {
    for (const src of candidates(def.image)) {
      let img;
      try { img = await loadImage(src); } catch (e) { continue; }
      try { return processCharacterImage(img, def.holes); } catch (e) {
        console.warn('Could not process ' + src, e);
        return { full: src, head: src, face: null };
      }
    }
    const svg = fallbackSvg(def);
    return { full: svg, head: svg, face: null };
  }

  window.CharacterArt = {
    images: {},
    faces: {},
    processCharacterImage,
    async loadAll(onProgress) {
      let done = 0;
      for (const def of window.CHARACTERS) {
        const art = await loadCharacter(def);
        this.images[def.id] = { full: art.full, head: art.head };
        this.faces[def.id] = art.face;
        onProgress(++done / window.CHARACTERS.length);
      }
    }
  };
})();
