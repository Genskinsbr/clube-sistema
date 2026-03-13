(() => {
  const $ = (id) => document.getElementById(id);

  const canvas = $("canvas");
  const ctx = canvas.getContext("2d", { alpha: true });
  const stage = $("stage");
  const textHud = $("textHud");

  const ui = {
    gridToggle: $("gridToggle"),
    gridOpacity: $("gridOpacity"),
    aspect: $("aspect"),
    fitMode: $("fitMode"),
    motionMode: $("motionMode"),
    paletteA: $("paletteA"),

    tintMotion: $("tintMotion"),
    mediaTintMotion: $("mediaTintMotion"),
    overlayTintMotion: $("overlayTintMotion"),
    tintDuration: $("tintDuration"),
    mediaTintOpacity: $("mediaTintOpacity"),
    overlayTintOpacity: $("overlayTintOpacity"),

    sceneMode: $("sceneMode"),
    sceneDuration: $("sceneDuration"),

    speed: $("speed"),
    contrast: $("contrast"),
    light: $("light"),
    tilt3d: $("tilt3d"),
    complexity: $("complexity"),
    regen: $("regen"),
    reset: $("reset"),

    layoutMode: $("layoutMode"),
    layoutDir: $("layoutDir"),
    layoutAmt: $("layoutAmt"),
    layoutSmooth: $("layoutSmooth"),

    pauseBtn: $("pauseBtn"),

    selId: $("selId"),
    selType: $("selType"),
    selName: $("selName"),

    cellPalette: $("cellPalette"),
    cellColor: $("cellColor"),
    applyCellColor: $("applyCellColor"),
    autoCell: $("autoCell"),
    clearCell: $("clearCell"),

    exportPng: $("exportPng"),
    recSeconds: $("recSeconds"),
    recFps: $("recFps"),
    recRes: $("recRes"),
    recStart: $("recStart"),
    recStop: $("recStop"),

    addText: $("addText"),
    deleteText: $("deleteText"),
    bringFront: $("bringFront"),
    sendBack: $("sendBack"),

    textFont: $("textFont"),
    textSize: $("textSize"),
    textColor: $("textColor"),
    textOpacity: $("textOpacity"),
    textTracking: $("textTracking"),
    textAlign: $("textAlign"),
    textBoxW: $("textBoxW"),
    textLineH: $("textLineH"),

    assetTintMode: $("assetTintMode"),
    assetTint: $("assetTint"),
    assetOpacity: $("assetOpacity"),

    assetsMount: $("assetsMount"),
  };

  const PALETTES = {
    vermelho: ["#ff8564", "#ff4c2c", "#ff0016"],
    verde: ["#00bd64", "#00ae40", "#007529"],
    azul: ["#54b7dc", "#009edd", "#006eaa"],
    neutro: ["#111111", "#ffffff", "#9c9d9d", "#d2d3d3", "#b4b4b5", "#858585", "#bcbccd", "#e3e4e5"],
  };

  const ASPECTS = {
    reels: 9 / 16,
    feed: 4 / 5,
    horiz: 16 / 9,
    square: 1,
  };

  const state = {
    dpr: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
    screenW: 0,
    screenH: 0,
    cols: 4,
    rows: 4,
    blocks: [],
    media: new Map(),
    selectedBlockId: null,

    paused: false,
    pauseTimeSec: 0,
    lastTimeSec: 0,

    overlays: [],
    selectedOverlayId: null,

    assets: {
      uiReady: false,
      selectEl: null,
      addBtn: null,
    },

    assetCache: new Map(),
    sceneSeed: 1337,
    tintSeed: 7331,
  };

  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
  function wrap01(x) { const y = x - Math.floor(x); return y < 0 ? y + 1 : y; }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rotateArray(arr, shift) {
    const n = arr.length;
    const s = ((shift % n) + n) % n;
    return arr.map((_, i) => arr[(i + s) % n]);
  }

  function shuffleArrayDeterministic(arr, seed) {
    const rnd = mulberry32(seed);
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "").trim();
    const full = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
    const n = parseInt(full, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToCss({ r, g, b }) {
    return `rgb(${r},${g},${b})`;
  }

  function applyContrastToRgbString(rgb, contrast = 1) {
    const m = rgb.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (!m) return rgb;
    let r = parseInt(m[1], 10), g = parseInt(m[2], 10), b = parseInt(m[3], 10);
    const mid = 128;
    r = Math.round(mid + (r - mid) * contrast);
    g = Math.round(mid + (g - mid) * contrast);
    b = Math.round(mid + (b - mid) * contrast);
    return rgbToCss({
      r: Math.max(0, Math.min(255, r)),
      g: Math.max(0, Math.min(255, g)),
      b: Math.max(0, Math.min(255, b)),
    });
  }

  function lerpColor(c1, c2, t) {
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    return rgbToCss({
      r: Math.round(lerp(a.r, b.r, t)),
      g: Math.round(lerp(a.g, b.g, t)),
      b: Math.round(lerp(a.b, b.b, t)),
    });
  }

  function pickStops(name) {
    return (PALETTES[name] || PALETTES.azul).slice();
  }

  function sampleStopsForGradient(stops) {
    if (stops.length <= 3) return stops.slice(0, 3);
    const mid = Math.floor(stops.length * 0.55);
    return [stops[0], stops[mid], stops[stops.length - 1]];
  }

  function getTintShift(block, timeSec, mode, dur) {
    if (mode === "none") return 0;
    const step = Math.floor(timeSec / Math.max(0.8, dur));

    if (mode === "cycleY") return (block.gy + step) % 3;
    if (mode === "cycleX") return (block.gx + step) % 3;
    if (mode === "bandsY") return ((block.gy % 3) + step) % 3;
    if (mode === "bandsX") return ((block.gx % 3) + step) % 3;

    if (mode === "pingpong") {
      const phase = Math.floor(timeSec / Math.max(0.8, dur)) % 4;
      return phase <= 1 ? phase : (4 - phase);
    }

    if (mode === "flash") {
      return (step + block.gx + block.gy) % 3;
    }

    if (mode === "shuffle") {
      return (step + block.gx + block.gy) % 3;
    }

    return 0;
  }

  function getPaletteTriadAnimated(block, paletteName, motionName, duration, timeSec, seedOffset = 0) {
    let base = sampleStopsForGradient(pickStops(paletteName));

    if (motionName === "shuffle") {
      const step = Math.floor(timeSec / Math.max(0.8, duration));
      return shuffleArrayDeterministic(base, state.tintSeed + seedOffset + step + block.gx * 17 + block.gy * 31);
    }

    const shift = getTintShift(block, timeSec, motionName, duration);
    return rotateArray(base, shift);
  }

  function getSingleTintColor(block, paletteName, motionName, duration, timeSec, seedOffset = 0) {
    const triad = getPaletteTriadAnimated(block, paletteName, motionName, duration, timeSec, seedOffset);
    return triad[1] || triad[0] || "#ffffff";
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    state.screenW = Math.floor(rect.width);
    state.screenH = Math.floor(rect.height);

    canvas.width = Math.floor(state.screenW * state.dpr);
    canvas.height = Math.floor(state.screenH * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    layoutOverlaysDom();
  }

  function setAspect(key) {
    const ar = ASPECTS[key] ?? ASPECTS.feed;
    stage.style.aspectRatio = `${ar}`;
    resizeCanvas();
  }

  function normalizeWeights(w) {
    const minW = 0.11;
    const ww = w.map(v => Math.max(minW, v));
    const sum = ww.reduce((a, b) => a + b, 0);
    return ww.map(v => v / sum);
  }

  function enforceMinSpacingSoft(arr, pad) {
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < arr.length - 1; i++) {
        const lo = arr[i - 1] + pad;
        const hi = arr[i + 1] - pad;
        arr[i] = Math.max(lo, Math.min(arr[i], hi));
      }
    }
  }

  function makeLayoutState() {
    return {
      seed: Math.floor(Math.random() * 1e9),
      lastKey: "",
      progress: 0,
      lastTime: null,
      fromCol: [0.25, 0.25, 0.25, 0.25],
      fromRow: [0.25, 0.25, 0.25, 0.25],
      toCol: [0.25, 0.25, 0.25, 0.25],
      toRow: [0.25, 0.25, 0.25, 0.25],
      smoothXs: null,
      smoothYs: null,
    };
  }

  const layoutScreen = makeLayoutState();

  function makeTargetWeights(mode, amt, dir, seed) {
    const rnd = mulberry32(seed);
    const a = clamp01(amt);
    const rand = (min, max) => min + (max - min) * rnd();

    let cw = [1, 1, 1, 1];
    let rw = [1, 1, 1, 1];

    const tiltToRight = dir === "right" ? 1 : dir === "left" ? -1 : 0;
    const tiltToDown = dir === "down" ? 1 : dir === "up" ? -1 : 0;

    function biasIndex(i, sign) {
      const centered = (i - 1.5) / 1.5;
      return 1 + a * 0.22 * centered * sign;
    }

    if (mode === "morph") {
      const pool = ["stripeV", "stripeH", "twoCols", "twoRows", "frameCenter", "frameCorner", "ladder", "balance", "quadrant", "ripple"];
      mode = pool[Math.floor(rnd() * pool.length)];
    }

    if (mode === "quadrant") {
      const s = 1 + a * rand(0.6, 1.2);
      const inv = 2 - s;
      const corner = ["tl", "tr", "bl", "br"][Math.floor(rnd() * 4)];

      if (corner === "tl" || corner === "bl") cw = [s, s, inv, inv];
      if (corner === "tr" || corner === "br") cw = [inv, inv, s, s];
      if (corner === "tl" || corner === "tr") rw = [s, s, inv, inv];
      if (corner === "bl" || corner === "br") rw = [inv, inv, s, s];
    }

    if (mode === "ripple") {
      cw = cw.map((_, i) => 1 + a * rand(-0.35, 0.95) * biasIndex(i, tiltToRight));
      rw = rw.map((_, j) => 1 + a * rand(-0.35, 0.95) * biasIndex(j, tiltToDown));
      const hot = rnd() < 0.5 ? 0 : 3;
      cw[hot] *= 1 + a * rand(0.25, 0.85);
      rw[hot] *= 1 + a * rand(0.20, 0.70);
    }

    if (mode === "stripeV") {
      const hero = Math.floor(rnd() * 4);
      cw = cw.map((_, i) => (1 - a * 0.18 + a * rand(-0.12, 0.20)) * biasIndex(i, tiltToRight));
      cw[hero] = (1 + a * rand(0.9, 1.6)) * biasIndex(hero, tiltToRight);
      rw = rw.map((_, j) => (1 + a * rand(-0.20, 0.45)) * biasIndex(j, tiltToDown));
    }

    if (mode === "stripeH") {
      const hero = Math.floor(rnd() * 4);
      rw = rw.map((_, j) => (1 - a * 0.18 + a * rand(-0.12, 0.20)) * biasIndex(j, tiltToDown));
      rw[hero] = (1 + a * rand(0.9, 1.6)) * biasIndex(hero, tiltToDown);
      cw = cw.map((_, i) => (1 + a * rand(-0.20, 0.45)) * biasIndex(i, tiltToRight));
    }

    if (mode === "twoCols") {
      const a1 = Math.floor(rnd() * 4);
      const a2 = (a1 + 1 + Math.floor(rnd() * 3)) % 4;
      cw = cw.map((_, i) => (1 - a * 0.20 + a * rand(-0.12, 0.22)) * biasIndex(i, tiltToRight));
      cw[a1] = (1 + a * rand(0.6, 1.25)) * biasIndex(a1, tiltToRight);
      cw[a2] = (1 + a * rand(0.6, 1.25)) * biasIndex(a2, tiltToRight);
      rw = rw.map((_, j) => (1 + a * rand(-0.20, 0.45)) * biasIndex(j, tiltToDown));
    }

    if (mode === "twoRows") {
      const a1 = Math.floor(rnd() * 4);
      const a2 = (a1 + 1 + Math.floor(rnd() * 3)) % 4;
      rw = rw.map((_, j) => (1 - a * 0.20 + a * rand(-0.12, 0.22)) * biasIndex(j, tiltToDown));
      rw[a1] = (1 + a * rand(0.6, 1.25)) * biasIndex(a1, tiltToDown);
      rw[a2] = (1 + a * rand(0.6, 1.25)) * biasIndex(a2, tiltToDown);
      cw = cw.map((_, i) => (1 + a * rand(-0.20, 0.45)) * biasIndex(i, tiltToRight));
    }

    if (mode === "frameCenter") {
      const mid = 1 + a * rand(1.0, 1.8);
      const edge = 1 - a * rand(0.2, 0.55);
      cw = [edge, mid, mid, edge].map((v, i) => v * biasIndex(i, tiltToRight));
      rw = [edge, mid, mid, edge].map((v, j) => v * biasIndex(j, tiltToDown));
    }

    if (mode === "frameCorner") {
      const fat = 1 + a * rand(0.8, 1.5);
      const slim = 1 - a * rand(0.15, 0.45);
      const corner = ["tl", "tr", "bl", "br"][Math.floor(rnd() * 4)];
      cw = corner === "tl" || corner === "bl" ? [fat, fat, slim, slim] : [slim, slim, fat, fat];
      rw = corner === "tl" || corner === "tr" ? [fat, fat, slim, slim] : [slim, slim, fat, fat];
      cw = cw.map((v, i) => v * biasIndex(i, tiltToRight));
      rw = rw.map((v, j) => v * biasIndex(j, tiltToDown));
    }

    if (mode === "ladder") {
      const k = 1 + a * rand(0.35, 1.0);
      cw[Math.floor(rnd() * 4)] *= k;
      rw[Math.floor(rnd() * 4)] *= k;
      cw = cw.map((v, i) => v * (1 + a * 0.12 * (i - 1.5) * tiltToRight));
      rw = rw.map((v, j) => v * (1 + a * 0.12 * (j - 1.5) * tiltToDown));
    }

    if (mode === "balance") {
      cw = cw.map((_, i) => (1 + a * rand(-0.28, 0.55)) * biasIndex(i, tiltToRight));
      rw = rw.map((_, j) => (1 + a * rand(-0.28, 0.55)) * biasIndex(j, tiltToDown));
    }

    return { cw: normalizeWeights(cw), rw: normalizeWeights(rw) };
  }

  function smoothLines(lines, dt, smooth, layoutState, W, H) {
    const strength = clamp01(smooth);
    const alpha = 1 - Math.exp(-dt * (2 + strength * 18));

    if (!layoutState.smoothXs || !layoutState.smoothYs) {
      layoutState.smoothXs = lines.xs.slice();
      layoutState.smoothYs = lines.ys.slice();
      return { xs: lines.xs, ys: lines.ys };
    }

    for (let i = 0; i < lines.xs.length; i++) layoutState.smoothXs[i] = lerp(layoutState.smoothXs[i], lines.xs[i], alpha);
    for (let j = 0; j < lines.ys.length; j++) layoutState.smoothYs[j] = lerp(layoutState.smoothYs[j], lines.ys[j], alpha);

    layoutState.smoothXs[0] = 0;
    layoutState.smoothXs[layoutState.smoothXs.length - 1] = W;
    layoutState.smoothYs[0] = 0;
    layoutState.smoothYs[layoutState.smoothYs.length - 1] = H;

    return { xs: layoutState.smoothXs.slice(), ys: layoutState.smoothYs.slice() };
  }

  function computeLayoutLinesGeneric(timeSec, p, W, H, layoutState) {
    const cols = state.cols;
    const rows = state.rows;
    const mode = p.layoutMode || "morph";
    const dir = p.layoutDir || "right";
    const amt = typeof p.layoutAmt === "number" ? p.layoutAmt : 0.35;
    const duration = 3.4;
    const smooth = typeof p.layoutSmooth === "number" ? p.layoutSmooth : 0.72;

    if (layoutState.lastTime == null) layoutState.lastTime = timeSec;
    const dt = Math.max(0.001, Math.min(0.05, timeSec - layoutState.lastTime));
    layoutState.lastTime = timeSec;

    if (mode === "scrollX" || mode === "scrollY" || mode === "scrollXY") {
      const baseX = [0, W * 0.25, W * 0.5, W * 0.75, W];
      const baseY = [0, H * 0.25, H * 0.5, H * 0.75, H];

      const sx = (dir === "left") ? -1 : 1;
      const sy = (dir === "up") ? -1 : 1;

      const fx = wrap01(timeSec / Math.max(0.8, duration)) * sx;
      const fy = wrap01(timeSec / Math.max(0.8, duration)) * sy;

      let xs = baseX.slice();
      let ys = baseY.slice();

      if (mode === "scrollX" || mode === "scrollXY") xs = xs.map(v => v + (fx * W) / cols);
      if (mode === "scrollY" || mode === "scrollXY") ys = ys.map(v => v + (fy * H) / rows);

      xs = [0, ...xs.slice(1, 4).map(v => ((v % W) + W) % W).sort((a, b) => a - b), W];
      ys = [0, ...ys.slice(1, 4).map(v => ((v % H) + H) % H).sort((a, b) => a - b), H];

      enforceMinSpacingSoft(xs, 10);
      enforceMinSpacingSoft(ys, 10);
      return smoothLines({ xs, ys }, dt, smooth, layoutState, W, H);
    }

    const key = `${mode}|${dir}|${Math.round(amt * 100)}`;
    if (layoutState.lastKey !== key) {
      layoutState.lastKey = key;
      layoutState.progress = 0;
      layoutState.smoothXs = null;
      layoutState.smoothYs = null;

      const a = makeTargetWeights(mode, amt, dir, layoutState.seed++);
      const b = makeTargetWeights(mode, amt, dir, layoutState.seed++);
      layoutState.fromCol = a.cw.slice();
      layoutState.fromRow = a.rw.slice();
      layoutState.toCol = b.cw.slice();
      layoutState.toRow = b.rw.slice();
    }

    const morphSpeed = 1 / Math.max(0.8, duration);
    layoutState.progress += morphSpeed * dt;

    while (layoutState.progress >= 1) {
      layoutState.progress -= 1;
      layoutState.fromCol = layoutState.toCol.slice();
      layoutState.fromRow = layoutState.toRow.slice();
      const next = makeTargetWeights(mode, amt, dir, layoutState.seed++);
      layoutState.toCol = next.cw.slice();
      layoutState.toRow = next.rw.slice();
    }

    const t = smoothstep(layoutState.progress);
    const cw = layoutState.fromCol.map((v, i) => lerp(v, layoutState.toCol[i], t));
    const rw = layoutState.fromRow.map((v, i) => lerp(v, layoutState.toRow[i], t));

    const xs = new Array(cols + 1);
    const ys = new Array(rows + 1);
    xs[0] = 0;
    ys[0] = 0;

    for (let i = 0; i < cols; i++) xs[i + 1] = xs[i] + cw[i] * W;
    for (let j = 0; j < rows; j++) ys[j + 1] = ys[j] + rw[j] * H;

    xs[0] = 0; xs[cols] = W;
    ys[0] = 0; ys[rows] = H;

    enforceMinSpacingSoft(xs, 10);
    enforceMinSpacingSoft(ys, 10);

    return smoothLines({ xs, ys }, dt, smooth, layoutState, W, H);
  }

  function generateBlocks(complexity = 9) {
    const maxSplits = Math.max(1, Math.min(14, parseInt(complexity, 10) || 9));
    let rects = [{ x: 0, y: 0, w: state.cols, h: state.rows }];

    function canSplit(r) {
      return (r.w > 1 || r.h > 1);
    }

    for (let i = 0; i < maxSplits; i++) {
      const candidates = rects
        .map((r, idx) => ({ r, idx, area: r.w * r.h }))
        .filter(o => canSplit(o.r));

      if (!candidates.length) break;

      candidates.sort((a, b) => b.area - a.area);
      const pick = candidates[Math.floor(Math.random() * Math.min(candidates.length, 4))];
      const r = pick.r;

      const bias = r.w / (r.h || 1);
      let vertical = Math.random() < (bias >= 1 ? 0.58 : 0.42);
      if (r.w === 1) vertical = false;
      if (r.h === 1) vertical = true;

      if (vertical) {
        const cut = 1 + Math.floor(Math.random() * (r.w - 1));
        const a = { x: r.x, y: r.y, w: cut, h: r.h };
        const b = { x: r.x + cut, y: r.y, w: r.w - cut, h: r.h };
        rects.splice(pick.idx, 1, a, b);
      } else {
        const cut = 1 + Math.floor(Math.random() * (r.h - 1));
        const a = { x: r.x, y: r.y, w: r.w, h: cut };
        const b = { x: r.x, y: r.y + cut, w: r.w, h: r.h - cut };
        rects.splice(pick.idx, 1, a, b);
      }
    }

    state.blocks = rects.map((r, i) => ({
      id: `b${i}`,
      gx: r.x,
      gy: r.y,
      gw: r.w,
      gh: r.h,
      phase: Math.random() * Math.PI * 2,
      dir: Math.random() * Math.PI * 2,
      overrideMode: "auto",
      overrideColor: null,
    }));

    state.sceneSeed = Math.floor(Math.random() * 1e9);
    state.tintSeed = Math.floor(Math.random() * 1e9);
    if (state.selectedBlockId && !state.blocks.find(b => b.id === state.selectedBlockId)) {
      state.selectedBlockId = null;
    }
  }

  function blockToPx(b, lines) {
    const x = lines.xs[b.gx];
    const y = lines.ys[b.gy];
    const w = lines.xs[b.gx + b.gw] - lines.xs[b.gx];
    const h = lines.ys[b.gy + b.gh] - lines.ys[b.gy];
    return { x, y, w, h };
  }

  function getBlockById(id) {
    return state.blocks.find(b => b.id === id) || null;
  }

  function getParamsFromUI() {
    return {
      gridOn: ui.gridToggle.checked,
      gridOpacity: parseFloat(ui.gridOpacity.value),
      motionMode: ui.motionMode.value,
      tintMotion: ui.tintMotion.value,
      mediaTintMotion: ui.mediaTintMotion.value,
      overlayTintMotion: ui.overlayTintMotion.value,
      tintDuration: parseFloat(ui.tintDuration.value),
      mediaTintOpacity: parseFloat(ui.mediaTintOpacity.value),
      overlayTintOpacity: parseFloat(ui.overlayTintOpacity.value),
      palette: ui.paletteA.value,
      speed: parseFloat(ui.speed.value),
      contrast: parseFloat(ui.contrast.value),
      light: parseFloat(ui.light.value),
      fitMode: ui.fitMode.value,
      layoutMode: ui.layoutMode.value,
      layoutDir: ui.layoutDir.value,
      layoutAmt: parseFloat(ui.layoutAmt.value),
      layoutSmooth: parseFloat(ui.layoutSmooth.value),
      sceneMode: ui.sceneMode.value,
      sceneDuration: parseFloat(ui.sceneDuration.value),
    };
  }

  function drawGrid(targetCtx, p, lines, W, H) {
    if (!p.gridOn) return;
    const op = p.gridOpacity;
    if (op <= 0.001) return;

    targetCtx.save();
    targetCtx.lineWidth = 1;
    targetCtx.strokeStyle = `rgba(255,255,255,${0.55 * op})`;

    for (let i = 0; i < lines.xs.length; i++) {
      targetCtx.beginPath();
      targetCtx.moveTo(lines.xs[i], 0);
      targetCtx.lineTo(lines.xs[i], H);
      targetCtx.stroke();
    }

    for (let j = 0; j < lines.ys.length; j++) {
      targetCtx.beginPath();
      targetCtx.moveTo(0, lines.ys[j]);
      targetCtx.lineTo(W, lines.ys[j]);
      targetCtx.stroke();
    }

    targetCtx.strokeStyle = `rgba(255,255,255,${0.75 * op})`;
    targetCtx.strokeRect(0.5, 0.5, W - 1, H - 1);
    targetCtx.restore();
  }

  function drawSelectionOutline(targetCtx, timeSec, lines) {
    const id = state.selectedBlockId;
    if (!id) return;
    const b = getBlockById(id);
    if (!b) return;

    const { x, y, w, h } = blockToPx(b, lines);
    const pulse = 0.55 + 0.45 * Math.sin(timeSec * 2.2);

    targetCtx.save();
    targetCtx.lineWidth = 2;
    targetCtx.strokeStyle = `rgba(255,255,255,${0.35 + 0.35 * pulse})`;
    targetCtx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    targetCtx.restore();
  }

  function drawBlockSolidRect(targetCtx, color, rect) {
    targetCtx.fillStyle = color;
    targetCtx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  function drawBlockGradientRect(targetCtx, b, timeSec, p, rect) {
    const { x, y, w, h } = rect;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const tt = timeSec * p.speed;

    let driftX = 0;
    let driftY = 0;
    let sweep = 0;

    if (p.motionMode === "drift") {
      driftX = 0.18 * Math.sin(tt * 0.9 + b.phase);
      driftY = 0.18 * Math.cos(tt * 0.7 + b.phase * 0.7);
    } else if (p.motionMode === "pulse") {
      driftX = 0.08 * Math.sin(tt * 1.6 + b.phase);
      driftY = 0.08 * Math.cos(tt * 1.35 + b.phase);
      sweep = 0.28 * (0.5 + 0.5 * Math.sin(tt * 1.1 + b.phase));
    } else if (p.motionMode === "sweep") {
      sweep = 0.65 * (0.5 + 0.5 * Math.sin(tt * 0.9 + b.phase));
      driftX = 0.10 * Math.sin(tt * 0.8 + b.phase);
    } else if (p.motionMode === "orbit") {
      const r = 0.22;
      driftX = r * Math.sin(tt * 0.75 + b.phase);
      driftY = r * Math.cos(tt * 0.75 + b.phase);
      sweep = 0.25 * (0.5 + 0.5 * Math.sin(tt * 1.0 + b.phase));
    }

    const dir2 = b.dir + 0.15 * Math.sin(tt * 0.6 + b.phase);
    const dx = Math.cos(dir2);
    const dy = Math.sin(dir2);

    const p1x = cx - dx * w * (0.65 + sweep) + driftX * w;
    const p1y = cy - dy * h * (0.65 + sweep) + driftY * h;
    const p2x = cx + dx * w * (0.65 + sweep) + driftX * w;
    const p2y = cy + dy * h * (0.65 + sweep) + driftY * h;

    const stops = getPaletteTriadAnimated(b, p.palette, p.tintMotion, p.tintDuration, timeSec, 0);
    const c0 = applyContrastToRgbString(lerpColor(stops[0], stops[0], 0), p.contrast);
    const c1 = applyContrastToRgbString(lerpColor(stops[1], stops[1], 0), p.contrast);
    const c2 = applyContrastToRgbString(lerpColor(stops[2], stops[2], 0), p.contrast);

    const g = targetCtx.createLinearGradient(p1x, p1y, p2x, p2y);
    g.addColorStop(0.0, c0);
    g.addColorStop(0.55, c1);
    g.addColorStop(0.91, c2);

    targetCtx.fillStyle = g;
    targetCtx.fillRect(x, y, w, h);

    const lx = cx + Math.sin(tt * 0.55 + b.phase) * w * 0.22;
    const ly = cy + Math.cos(tt * 0.45 + b.phase) * h * 0.22;
    const rg = targetCtx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.95);
    rg.addColorStop(0.0, `rgba(255,255,255,${0.22 * p.light})`);
    rg.addColorStop(0.55, `rgba(255,255,255,${0.08 * p.light})`);
    rg.addColorStop(1.0, `rgba(255,255,255,0)`);

    targetCtx.save();
    targetCtx.globalCompositeOperation = "screen";
    targetCtx.fillStyle = rg;
    targetCtx.fillRect(x, y, w, h);
    targetCtx.restore();
  }

  function drawMediaRect(targetCtx, media, p, rect, block, timeSec) {
    const { x, y, w, h } = rect;

    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.rect(x, y, w, h);
    targetCtx.clip();

    const el = media.el;
    const iw = el.videoWidth || el.naturalWidth || 1;
    const ih = el.videoHeight || el.naturalHeight || 1;

    const targetAR = w / h;
    const srcAR = iw / ih;

    let drawX = x, drawY = y, drawW = w, drawH = h;
    let sx = 0, sy = 0, sw = iw, sh = ih;

    if (p.fitMode === "contain") {
      if (srcAR > targetAR) {
        drawW = w;
        drawH = w / srcAR;
        drawX = x;
        drawY = y + (h - drawH) / 2;
      } else {
        drawH = h;
        drawW = h * srcAR;
        drawX = x + (w - drawW) / 2;
        drawY = y;
      }

      targetCtx.fillStyle = "rgba(0,0,0,0.25)";
      targetCtx.fillRect(x, y, w, h);
      targetCtx.drawImage(el, 0, 0, iw, ih, drawX, drawY, drawW, drawH);
    } else {
      if (srcAR > targetAR) {
        sh = ih;
        sw = ih * targetAR;
        sx = (iw - sw) / 2;
      } else {
        sw = iw;
        sh = iw / targetAR;
        sy = (ih - sh) / 2;
      }
      targetCtx.drawImage(el, sx, sy, sw, sh, x, y, w, h);
      drawX = x; drawY = y; drawW = w; drawH = h;
    }

    if (p.mediaTintMotion !== "none" && p.mediaTintOpacity > 0.001) {
      const tintColor = getSingleTintColor(block, p.palette, p.mediaTintMotion, p.tintDuration, timeSec, 5000);

      targetCtx.save();
      targetCtx.globalCompositeOperation = "source-atop";
      targetCtx.globalAlpha = clamp01(p.mediaTintOpacity);
      targetCtx.fillStyle = tintColor;
      targetCtx.fillRect(drawX, drawY, drawW, drawH);
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  function drawQuadrantOverlayTint(targetCtx, block, rect, p, timeSec) {
    if (p.overlayTintMotion === "none" || p.overlayTintOpacity <= 0.001) return;

    const tintColor = getSingleTintColor(block, p.palette, p.overlayTintMotion, p.tintDuration, timeSec, 9000);
    targetCtx.save();
    targetCtx.globalAlpha = clamp01(p.overlayTintOpacity);
    targetCtx.fillStyle = tintColor;
    targetCtx.fillRect(rect.x, rect.y, rect.w, rect.h);
    targetCtx.restore();
  }

  function drawContentIntoRect(targetCtx, blockId, rect, timeSec, p) {
    const b = getBlockById(blockId);
    if (!b) return;

    if (b.overrideMode === "solid" && b.overrideColor) {
      drawBlockSolidRect(targetCtx, b.overrideColor, rect);
    } else {
      drawBlockGradientRect(targetCtx, b, timeSec, p, rect);
    }

    const media = state.media.get(blockId);
    if (media) {
      drawMediaRect(targetCtx, media, p, rect, b, timeSec);
    }

    drawQuadrantOverlayTint(targetCtx, b, rect, p, timeSec);
  }

  function drawContentClipped(targetCtx, clipRect, drawFn) {
    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    targetCtx.clip();
    drawFn();
    targetCtx.restore();
  }

  function invertPermutation(map) {
    const inv = new Array(map.length);
    for (let i = 0; i < map.length; i++) inv[map[i]] = i;
    return inv;
  }

  function buildPermutation(n, sceneMode, sceneIndex) {
    if (sceneMode === "none") return Array.from({ length: n }, (_, i) => i);

    const rnd = mulberry32((state.sceneSeed ^ ((sceneIndex + 1) * 99991)) >>> 0);
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    return perm;
  }

  function getPushVector(sceneMode, rect) {
    if (sceneMode === "pushLeft" || sceneMode === "carouselX" || sceneMode === "revealX" || sceneMode === "coverNextX" || sceneMode === "wipeX") return { dx: -rect.w, dy: 0 };
    if (sceneMode === "pushUp" || sceneMode === "carouselY" || sceneMode === "revealY" || sceneMode === "coverNextY" || sceneMode === "wipeY") return { dx: 0, dy: -rect.h };
    if (sceneMode === "pushDown") return { dx: 0, dy: rect.h };
    return { dx: rect.w, dy: 0 };
  }

  function renderSceneCard(targetCtx, mode, quadRect, outId, inId, timeSec, p, localT) {
    const push = getPushVector(mode, quadRect);

    if (mode === "splitX") {
      drawContentClipped(targetCtx, quadRect, () => {
        drawContentIntoRect(targetCtx, outId, {
          x: quadRect.x - quadRect.w * 0.5 * localT,
          y: quadRect.y,
          w: quadRect.w,
          h: quadRect.h,
        }, timeSec, p);

        drawContentIntoRect(targetCtx, inId, {
          x: quadRect.x + quadRect.w * (1 - localT),
          y: quadRect.y,
          w: quadRect.w,
          h: quadRect.h,
        }, timeSec, p);
      });
      return;
    }

    if (mode === "splitY") {
      drawContentClipped(targetCtx, quadRect, () => {
        drawContentIntoRect(targetCtx, outId, {
          x: quadRect.x,
          y: quadRect.y - quadRect.h * 0.5 * localT,
          w: quadRect.w,
          h: quadRect.h,
        }, timeSec, p);

        drawContentIntoRect(targetCtx, inId, {
          x: quadRect.x,
          y: quadRect.y + quadRect.h * (1 - localT),
          w: quadRect.w,
          h: quadRect.h,
        }, timeSec, p);
      });
      return;
    }

    if (mode === "revealX" || mode === "revealY" || mode === "wipeX" || mode === "wipeY") {
      drawContentClipped(targetCtx, quadRect, () => {
        drawContentIntoRect(targetCtx, outId, quadRect, timeSec, p);

        targetCtx.save();
        targetCtx.beginPath();

        if (mode === "revealX" || mode === "wipeX") {
          const w = quadRect.w * localT;
          targetCtx.rect(quadRect.x, quadRect.y, w, quadRect.h);
        } else {
          const h = quadRect.h * localT;
          targetCtx.rect(quadRect.x, quadRect.y, quadRect.w, h);
        }

        targetCtx.clip();
        drawContentIntoRect(targetCtx, inId, quadRect, timeSec, p);
        targetCtx.restore();
      });
      return;
    }

    if (mode === "coverNextX" || mode === "coverNextY") {
      drawContentClipped(targetCtx, quadRect, () => {
        drawContentIntoRect(targetCtx, outId, quadRect, timeSec, p);
        drawContentIntoRect(targetCtx, inId, {
          x: quadRect.x + push.dx * (1 - localT),
          y: quadRect.y + push.dy * (1 - localT),
          w: quadRect.w,
          h: quadRect.h,
        }, timeSec, p);
      });
      return;
    }

    drawContentClipped(targetCtx, quadRect, () => {
      drawContentIntoRect(targetCtx, outId, {
        x: quadRect.x + push.dx * localT,
        y: quadRect.y + push.dy * localT,
        w: quadRect.w,
        h: quadRect.h,
      }, timeSec, p);

      drawContentIntoRect(targetCtx, inId, {
        x: quadRect.x + push.dx * (localT - 1),
        y: quadRect.y + push.dy * (localT - 1),
        w: quadRect.w,
        h: quadRect.h,
      }, timeSec, p);
    });
  }

  function renderFrame(targetCtx, W, H, timeSec, p, layoutState, drawSelection) {
    const lines = computeLayoutLinesGeneric(timeSec, p, W, H, layoutState);
    targetCtx.clearRect(0, 0, W, H);

    const n = state.blocks.length;
    const sceneMode = p.sceneMode || "none";
    const dur = Math.max(0.8, p.sceneDuration || 3.4);

    if (sceneMode === "none") {
      for (const b of state.blocks) {
        const r = blockToPx(b, lines);
        drawContentIntoRect(targetCtx, b.id, r, timeSec, p);
      }
    } else {
      const sceneIndex = Math.floor(timeSec / dur);
      const localT = smoothstep((timeSec / dur) - sceneIndex);

      const from = buildPermutation(n, sceneMode, Math.max(0, sceneIndex - 1));
      const to = buildPermutation(n, sceneMode, sceneIndex);

      const invFrom = invertPermutation(from);
      const invTo = invertPermutation(to);

      for (let blockIdx = 0; blockIdx < n; blockIdx++) {
        const quadRect = blockToPx(state.blocks[blockIdx], lines);
        const contentOutIdx = invFrom[blockIdx];
        const contentInIdx = invTo[blockIdx];
        const outId = state.blocks[contentOutIdx].id;
        const inId = state.blocks[contentInIdx].id;

        renderSceneCard(targetCtx, sceneMode, quadRect, outId, inId, timeSec, p, localT);
      }
    }

    drawGrid(targetCtx, p, lines, W, H);
    if (drawSelection) drawSelectionOutline(targetCtx, timeSec, lines);
    return lines;
  }

  function updateSelectionUI() {
    const id = state.selectedBlockId;
    if (!id) {
      ui.selId.textContent = "nenhuma";
      ui.selType.textContent = "-";
      ui.selName.textContent = "-";
      return;
    }

    ui.selId.textContent = id;
    const b = getBlockById(id);
    const m = state.media.get(id);

    if (m) {
      ui.selType.textContent = m.type;
      ui.selName.textContent = m.name || "-";
      return;
    }

    if (b && b.overrideMode === "solid") {
      ui.selType.textContent = "cor sólida";
      ui.selName.textContent = b.overrideColor || "-";
      return;
    }

    ui.selType.textContent = "gradiente";
    ui.selName.textContent = ui.paletteA.value || "-";
  }

  function populatePaletteEditor() {
    ui.cellPalette.innerHTML = "";
    const names = Object.keys(PALETTES);

    for (const name of names) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      ui.cellPalette.appendChild(opt);
    }

    ui.cellPalette.value = "azul";
    populateColorList();
  }

  function populateColorList() {
    const palName = ui.cellPalette.value;
    const colors = PALETTES[palName] || [];
    ui.cellColor.innerHTML = "";

    colors.forEach((hex, idx) => {
      const opt = document.createElement("option");
      opt.value = hex;
      opt.textContent = `${palName} ${idx + 1} ${hex}`;
      ui.cellColor.appendChild(opt);
    });

    if (colors.length) ui.cellColor.value = colors[0];
  }

  function findPaletteNameByColor(hex) {
    const h = String(hex || "").toLowerCase();
    for (const [name, arr] of Object.entries(PALETTES)) {
      if (arr.map(x => x.toLowerCase()).includes(h)) return name;
    }
    return null;
  }

  function syncEditorUIToSelection() {
    const id = state.selectedBlockId;
    if (!id) return;

    const b = getBlockById(id);
    if (!b) return;

    if (b.overrideMode === "solid" && b.overrideColor) {
      const found = findPaletteNameByColor(b.overrideColor);
      if (found) ui.cellPalette.value = found;
      populateColorList();
      ui.cellColor.value = b.overrideColor;
    } else {
      ui.cellPalette.value = "azul";
      populateColorList();
    }
  }

  function pauseAllVideos() {
    for (const [, m] of state.media.entries()) {
      if (m && m.type === "video" && m.el) {
        try { m.el.pause(); } catch {}
      }
    }
  }

  function playAllVideos() {
    for (const [, m] of state.media.entries()) {
      if (m && m.type === "video" && m.el) {
        try { m.el.play().catch(() => {}); } catch {}
      }
    }
  }

  function togglePause() {
    state.paused = !state.paused;
    if (state.paused) {
      state.pauseTimeSec = state.lastTimeSec;
      pauseAllVideos();
      ui.pauseBtn.textContent = "Retomar";
    } else {
      playAllVideos();
      ui.pauseBtn.textContent = "Pausar";
    }
  }

  function setMediaForBlock(blockId, file) {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) return;

    const b = getBlockById(blockId);
    if (b) {
      b.overrideMode = "auto";
      b.overrideColor = null;
    }

    if (isVideo) {
      const v = document.createElement("video");
      v.src = url;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      v.addEventListener("canplay", () => {
        if (!state.paused) v.play().catch(() => {});
      });
      if (state.paused) {
        try { v.pause(); } catch {}
      }
      state.media.set(blockId, { type: "video", el: v, name: file.name });
    } else {
      const img = new Image();
      img.onload = () => {
        state.media.set(blockId, { type: "image", el: img, name: file.name });
      };
      img.src = url;
    }

    updateSelectionUI();
    syncEditorUIToSelection();
  }

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
  }

  function getOverlayById(id) {
    return state.overlays.find(o => o.id === id) || null;
  }

  function deselectOverlay() {
    state.selectedOverlayId = null;
    for (const o of state.overlays) {
      if (o.el) o.el.classList.remove("selected");
      if (o.handles) o.handles.style.display = "none";
    }
    syncTextUiFromSelection();
    syncAssetUiFromSelection();
  }

  function selectOverlay(id) {
    state.selectedOverlayId = id;
    for (const o of state.overlays) {
      const selected = o.id === id;
      if (o.el) o.el.classList.toggle("selected", selected);
      if (o.handles) o.handles.style.display = selected ? "block" : "none";
    }
    syncTextUiFromSelection();
    syncAssetUiFromSelection();
  }

  function clearAllOverlays() {
    for (const o of state.overlays) {
      try { o.el?.remove(); } catch {}
      try { o.handles?.remove(); } catch {}
    }
    state.overlays = [];
    state.selectedOverlayId = null;
  }

  let placingId = null;

  function cancelPlacing() {
    if (!placingId) return;
    const ov = getOverlayById(placingId);
    placingId = null;
    if (ov) {
      ov.isPlacing = false;
      ov.el?.classList.remove("placing");
    }
  }

  function clampStagePx(x, y) {
    return {
      x: Math.max(0, Math.min(state.screenW, x)),
      y: Math.max(0, Math.min(state.screenH, y)),
    };
  }

  function stageNormToPx(nx, ny, W, H) {
    return { x: nx * W, y: ny * H };
  }

  function pxToStageNorm(x, y, W, H) {
    return { nx: x / Math.max(1, W), ny: y / Math.max(1, H) };
  }

  function pickFontFamily(key) {
    if (key === "mythshire") return "Mythshire";
    return "parabolica";
  }

  function addTextOverlay() {
    const id = uid("txt");

    const ov = {
      id,
      type: "text",
      text: "Texto",
      fontKey: ui.textFont.value || "parabolica",
      size: parseFloat(ui.textSize.value || "72"),
      color: ui.textColor.value || "#ffffff",
      opacity: parseFloat(ui.textOpacity.value || "1"),
      tracking: parseFloat(ui.textTracking.value || "0"),
      align: ui.textAlign.value || "center",
      boxWN: clamp01(parseFloat(ui.textBoxW.value || "520") / 900),
      lineH: parseFloat(ui.textLineH.value || "1.08"),
      xN: 0.5,
      yN: 0.5,
      isEditing: false,
      isPlacing: true,
      el: null,
      inner: null,
      handles: null,
    };

    state.overlays.push(ov);

    const el = document.createElement("div");
    el.className = "overlayItem textItem placing";
    el.dataset.id = id;

    const inner = document.createElement("div");
    inner.className = "inner";
    inner.textContent = ov.text;

    el.appendChild(inner);
    textHud.appendChild(el);

    ov.el = el;
    ov.inner = inner;
    ov.handles = createHandlesForOverlay(ov);

    setTextDomStyle(ov);
    selectOverlay(id);

    placingId = id;

    let isDragging = false;
    let pointerOffset = { x: 0, y: 0 };

    el.addEventListener("pointerdown", (e) => {
      if (ov.isEditing) return;
      e.preventDefault();
      e.stopPropagation();

      selectOverlay(id);

      const rect = el.getBoundingClientRect();
      pointerOffset.x = e.clientX - (rect.left + rect.width / 2);
      pointerOffset.y = e.clientY - (rect.top + rect.height / 2);

      isDragging = true;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener("pointermove", (e) => {
      if (!isDragging) return;

      const stageRect = stage.getBoundingClientRect();
      const px = e.clientX - stageRect.left - pointerOffset.x;
      const py = e.clientY - stageRect.top - pointerOffset.y;
      const clamped = clampStagePx(px, py);
      const norm = pxToStageNorm(clamped.x, clamped.y, stageRect.width, stageRect.height);

      ov.xN = clamp01(norm.nx);
      ov.yN = clamp01(norm.ny);

      ov.isPlacing = false;
      ov.el.classList.remove("placing");
      placingId = null;

      layoutOverlaysDom();
    });

    el.addEventListener("pointerup", (e) => {
      if (!isDragging) return;
      isDragging = false;
      try { el.releasePointerCapture(e.pointerId); } catch {}
    });

    el.addEventListener("dblclick", (e) => {
      e.preventDefault();
      e.stopPropagation();
      startEditingText(ov);
    });

    return ov;
  }

  function startEditingText(ov) {
    if (!ov || ov.type !== "text") return;
    ov.isEditing = true;
    ov.el.classList.add("editing");
    ov.inner.setAttribute("contenteditable", "true");
    ov.inner.focus();

    const range = document.createRange();
    range.selectNodeContents(ov.inner);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function stopEditingText(ov) {
    if (!ov || ov.type !== "text") return;
    ov.isEditing = false;
    ov.el.classList.remove("editing");
    ov.inner.removeAttribute("contenteditable");
    ov.text = ov.inner.textContent || "";
    setTextDomStyle(ov);
    layoutOverlaysDom();
  }

  document.addEventListener("pointerdown", (e) => {
    const t = e.target;
    if (!t) return;

    const insideOverlay = t.closest && t.closest(".overlayItem");
    const insideHandle = t.closest && t.closest(".overlayHandle");
    const insideHud = t.closest && t.closest("#textHud");

    if (!insideHud) return;
    if (!insideOverlay && !insideHandle) deselectOverlay();
  });

  document.addEventListener("focusout", (e) => {
    const t = e.target;
    if (!t) return;
    const el = t.closest && t.closest(".overlayItem");
    if (!el) return;
    const id = el.dataset.id;
    const ov = getOverlayById(id);
    if (ov && ov.type === "text" && ov.isEditing) stopEditingText(ov);
  });

  function applyTextUiToSelected() {
    const ov = getOverlayById(state.selectedOverlayId);
    if (!ov || ov.type !== "text") return;

    ov.fontKey = ui.textFont.value || ov.fontKey;
    ov.size = parseFloat(ui.textSize.value || ov.size);
    ov.color = ui.textColor.value || ov.color;
    ov.opacity = parseFloat(ui.textOpacity.value || ov.opacity);
    ov.tracking = parseFloat(ui.textTracking.value || ov.tracking);
    ov.align = ui.textAlign.value || ov.align;
    ov.boxWN = clamp01(parseFloat(ui.textBoxW.value || "520") / 900);
    ov.lineH = parseFloat(ui.textLineH.value || ov.lineH);

    setTextDomStyle(ov);
    layoutOverlaysDom();
  }

  function syncTextUiFromSelection() {
    const ov = getOverlayById(state.selectedOverlayId);
    if (!ov || ov.type !== "text") return;

    ui.textFont.value = ov.fontKey;
    ui.textSize.value = String(Math.round(ov.size));
    ui.textColor.value = ov.color;
    ui.textOpacity.value = String(ov.opacity);
    ui.textTracking.value = String(ov.tracking);
    ui.textAlign.value = ov.align;
    ui.textBoxW.value = String(Math.round((ov.boxWN || 0.55) * 900));
    ui.textLineH.value = String(ov.lineH || 1.08);
  }

  function setTextDomStyle(ov) {
    if (!ov.el || !ov.inner) return;

    const fam = pickFontFamily(ov.fontKey);
    ov.inner.style.fontFamily = fam;
    ov.inner.style.fontSize = `${ov.size}px`;
    ov.inner.style.color = ov.color;
    ov.el.style.opacity = String(ov.opacity);
    ov.inner.style.textAlign = ov.align;
    ov.inner.style.letterSpacing = `${ov.tracking}em`;
    ov.inner.style.lineHeight = String(ov.lineH || 1.08);

    const boxW = Math.max(0.02, Math.min(2.0, ov.boxWN || 0.55));
    ov.inner.style.width = `${boxW * 100}%`;
    ov.inner.style.maxWidth = `${boxW * 100}%`;
  }

  function applyAssetViewportStyle(ov) {
    if (!ov.assetWrap || !ov.assetBase || !ov.assetFx) return;

    const src = `./assets/images/${ov.filename}`;
    const w = Math.max(1, (ov.boxWN || 0.25) * state.screenW);
    const h = Math.max(1, w / (ov.aspect || 1));

    ov.assetWrap.style.width = `${w}px`;
    ov.assetWrap.style.height = `${h}px`;

    ov.assetBase.style.backgroundImage = `url("${src}")`;
    ov.assetBase.style.display = "block";

    ov.assetFx.style.display = "none";
    ov.el.style.opacity = String(ov.opacity ?? 1);

    const mode = ov.tintMode || "original";
    const tint = ov.tint || "#ffffff";

    if (mode === "original") return;

    if (mode === "flat") {
      ov.assetFx.style.display = "block";
      ov.assetFx.style.backgroundColor = tint;
      ov.assetFx.style.webkitMaskImage = `url("${src}")`;
      ov.assetFx.style.webkitMaskRepeat = "no-repeat";
      ov.assetFx.style.webkitMaskPosition = "center";
      ov.assetFx.style.webkitMaskSize = "contain";
      ov.assetFx.style.maskImage = `url("${src}")`;
      ov.assetFx.style.maskRepeat = "no-repeat";
      ov.assetFx.style.maskPosition = "center";
      ov.assetFx.style.maskSize = "contain";
      ov.assetBase.style.display = "none";
      return;
    }

    if (mode === "lumaDiff") {
      ov.assetFx.style.display = "block";
      ov.assetFx.style.backgroundImage = `linear-gradient(90deg, rgba(255,255,255,0.92) 0%, ${tint} 50%, rgba(255,255,255,0.85) 100%)`;
      ov.assetFx.style.webkitMaskImage = `url("${src}")`;
      ov.assetFx.style.webkitMaskRepeat = "no-repeat";
      ov.assetFx.style.webkitMaskPosition = "center";
      ov.assetFx.style.webkitMaskSize = "contain";
      ov.assetFx.style.maskImage = `url("${src}")`;
      ov.assetFx.style.maskRepeat = "no-repeat";
      ov.assetFx.style.maskPosition = "center";
      ov.assetFx.style.maskSize = "contain";
      ov.assetBase.style.display = "none";
    }
  }

  function applyAssetUiToSelected() {
    const ov = getOverlayById(state.selectedOverlayId);
    if (!ov || ov.type !== "asset") return;

    ov.tintMode = ui.assetTintMode.value;
    ov.tint = ui.assetTint.value;
    ov.opacity = parseFloat(ui.assetOpacity.value || "1");

    applyAssetViewportStyle(ov);
  }

  function syncAssetUiFromSelection() {
    const ov = getOverlayById(state.selectedOverlayId);
    if (!ov || ov.type !== "asset") return;

    ui.assetTintMode.value = ov.tintMode || "original";
    ui.assetTint.value = ov.tint || "#ffffff";
    ui.assetOpacity.value = String(ov.opacity ?? 1);
  }

  function layoutOverlaysDom() {
    for (const ov of state.overlays) {
      if (!ov.el) continue;
      const px0 = stageNormToPx(ov.xN, ov.yN, state.screenW, state.screenH);
      const px = clampStagePx(px0.x, px0.y);

      ov.el.style.left = `${px.x}px`;
      ov.el.style.top = `${px.y}px`;

      if (ov.type === "asset") applyAssetViewportStyle(ov);

      if (ov.handles) {
        ov.handles.style.left = `${px.x}px`;
        ov.handles.style.top = `${px.y}px`;
        updateHandlesBox(ov);
      }
    }
  }

  function deleteSelectedOverlay() {
    const id = state.selectedOverlayId;
    if (!id) return;
    const idx = state.overlays.findIndex(o => o.id === id);
    if (idx < 0) return;

    const ov = state.overlays[idx];
    try { ov.el?.remove(); } catch {}
    try { ov.handles?.remove(); } catch {}

    state.overlays.splice(idx, 1);
    state.selectedOverlayId = null;
  }

  function bringOverlayFront() {
    const id = state.selectedOverlayId;
    if (!id) return;
    const idx = state.overlays.findIndex(o => o.id === id);
    if (idx < 0) return;

    const [ov] = state.overlays.splice(idx, 1);
    state.overlays.push(ov);

    if (ov.el) textHud.appendChild(ov.el);
    if (ov.handles) textHud.appendChild(ov.handles);
  }

  function sendOverlayBack() {
    const id = state.selectedOverlayId;
    if (!id) return;
    const idx = state.overlays.findIndex(o => o.id === id);
    if (idx < 0) return;

    const [ov] = state.overlays.splice(idx, 1);
    state.overlays.unshift(ov);

    if (ov.el) textHud.insertBefore(ov.el, textHud.firstChild);
    if (ov.handles) textHud.insertBefore(ov.handles, textHud.firstChild);
  }

  function createHandlesForOverlay(ov) {
    const wrap = document.createElement("div");
    wrap.className = "overlayHandles";
    wrap.dataset.id = ov.id;
    wrap.style.display = "none";

    const box = document.createElement("div");
    box.className = "overlayBox";
    wrap.appendChild(box);

    const mk = (name) => {
      const h = document.createElement("div");
      h.className = `overlayHandle ${name}`;
      h.dataset.handle = name;
      wrap.appendChild(h);
      return h;
    };

    const hL = mk("left");
    const hR = mk("right");
    const hTL = mk("tl");
    const hTR = mk("tr");
    const hBL = mk("bl");
    const hBR = mk("br");

    textHud.appendChild(wrap);

    const onResizeStart = (handleName, e) => {
      e.preventDefault();
      e.stopPropagation();
      selectOverlay(ov.id);

      const start = {
        px: e.clientX,
        py: e.clientY,
        boxWN: ov.boxWN,
        size: ov.size || 100,
      };

      const rect = stage.getBoundingClientRect();

      const move = (ev) => {
        const dxN = (ev.clientX - start.px) / Math.max(1, rect.width);
        const dy = (ev.clientY - start.py);

        if (handleName === "left" || handleName === "right") {
          const s = handleName === "right" ? 1 : -1;
          ov.boxWN = Math.max(0.02, Math.min(2.0, start.boxWN + dxN * s));
        } else {
          ov.boxWN = Math.max(0.02, Math.min(2.0, start.boxWN + dxN * (handleName.includes("r") ? 1 : -1)));
          if (ov.type === "text") {
            const k = 1 + (dy / 220);
            ov.size = Math.max(4, Math.min(2000, start.size * k));
          }
        }

        if (ov.type === "text") setTextDomStyle(ov);
        if (ov.type === "asset") applyAssetViewportStyle(ov);
        layoutOverlaysDom();
      };

      const up = () => {
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", up, true);
      };

      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", up, true);
    };

    [hL, hR, hTL, hTR, hBL, hBR].forEach((h) => {
      h.addEventListener("pointerdown", (e) => onResizeStart(h.dataset.handle, e));
    });

    return wrap;
  }

  function updateHandlesBox(ov) {
    if (!ov.el || !ov.handles) return;
    const r = ov.el.getBoundingClientRect();
    ov.handles.style.width = `${r.width}px`;
    ov.handles.style.height = `${r.height}px`;

    const box = ov.handles.querySelector(".overlayBox");
    if (box) {
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
    }
  }

  function drawTextToCanvas(ctx2, ov, W, H) {
    const fam = pickFontFamily(ov.fontKey);
    const px = stageNormToPx(ov.xN, ov.yN, W, H);

    ctx2.save();
    ctx2.globalAlpha = clamp01(ov.opacity ?? 1);
    ctx2.fillStyle = ov.color || "#ffffff";
    ctx2.font = `${ov.size}px ${fam}`;
    ctx2.textBaseline = "top";
    ctx2.textAlign = ov.align || "center";

    const lines = String(ov.text || "").split("\n");
    const lineHpx = ov.size * (ov.lineH || 1.08);

    let drawX = px.x;
    if (ov.align === "left") drawX = px.x;
    if (ov.align === "center") drawX = px.x;
    if (ov.align === "right") drawX = px.x;

    for (let i = 0; i < lines.length; i++) {
      ctx2.fillText(lines[i], drawX, px.y + i * lineHpx);
    }

    ctx2.restore();
  }

  function loadAssetImage(filename) {
    if (state.assetCache.has(filename)) return state.assetCache.get(filename);
    const img = new Image();
    img.src = `./assets/images/${filename}`;
    state.assetCache.set(filename, img);
    return img;
  }

  function renderAssetOffscreen(ov, W) {
    const img = loadAssetImage(ov.filename);
    const iw = img.naturalWidth || 1;
    const ih = img.naturalHeight || 1;
    const drawW = Math.max(1, (ov.boxWN || 0.25) * W);
    const drawH = drawW * (ih / iw);

    const off = document.createElement("canvas");
    off.width = Math.max(1, Math.floor(drawW));
    off.height = Math.max(1, Math.floor(drawH));
    const octx = off.getContext("2d", { alpha: true });

    octx.clearRect(0, 0, off.width, off.height);

    const mode = ov.tintMode || "original";
    const tint = ov.tint || "#ffffff";

    if (mode === "original") {
      octx.drawImage(img, 0, 0, off.width, off.height);
      return off;
    }

    if (mode === "flat") {
      octx.drawImage(img, 0, 0, off.width, off.height);
      octx.globalCompositeOperation = "source-in";
      octx.fillStyle = tint;
      octx.fillRect(0, 0, off.width, off.height);
      octx.globalCompositeOperation = "source-over";
      return off;
    }

    if (mode === "lumaDiff") {
      octx.drawImage(img, 0, 0, off.width, off.height);
      octx.globalCompositeOperation = "source-in";
      const grad = octx.createLinearGradient(0, 0, off.width, 0);
      grad.addColorStop(0, "rgba(255,255,255,0.95)");
      grad.addColorStop(0.5, tint);
      grad.addColorStop(1, "rgba(255,255,255,0.85)");
      octx.fillStyle = grad;
      octx.fillRect(0, 0, off.width, off.height);
      octx.globalCompositeOperation = "source-over";
      return off;
    }

    octx.drawImage(img, 0, 0, off.width, off.height);
    return off;
  }

  function drawAssetToCanvas(ctx2, ov, W, H) {
    const px = stageNormToPx(ov.xN, ov.yN, W, H);
    const asset = renderAssetOffscreen(ov, W);

    ctx2.save();
    ctx2.globalAlpha = clamp01(ov.opacity ?? 1);
    ctx2.drawImage(asset, px.x - asset.width * 0.5, px.y - asset.height * 0.5);
    ctx2.restore();
  }

  function drawOverlaysToCanvas(ctx2, lines, W, H) {
    for (const ov of state.overlays) {
      if (ov.type === "text") drawTextToCanvas(ctx2, ov, W, H);
      if (ov.type === "asset") drawAssetToCanvas(ctx2, ov, W, H);
    }
  }

  function addAssetOverlay(filename) {
    const id = uid("ast");
    const img = loadAssetImage(filename);
    const aspect = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth / img.naturalHeight) : 1;

    const ov = {
      id,
      type: "asset",
      filename,
      tintMode: "original",
      tint: "#ffffff",
      opacity: 1,
      xN: 0.5,
      yN: 0.5,
      boxWN: 0.25,
      aspect,
      isPlacing: true,
      el: null,
      assetWrap: null,
      assetBase: null,
      assetFx: null,
      handles: null,
    };

    state.overlays.push(ov);

    const el = document.createElement("div");
    el.className = "overlayItem assetItem placing";
    el.dataset.id = id;

    const assetWrap = document.createElement("div");
    assetWrap.className = "assetWrap";

    const assetBase = document.createElement("div");
    assetBase.className = "assetBase";

    const assetFx = document.createElement("div");
    assetFx.className = "assetFx";

    assetWrap.appendChild(assetBase);
    assetWrap.appendChild(assetFx);
    el.appendChild(assetWrap);
    textHud.appendChild(el);

    ov.el = el;
    ov.assetWrap = assetWrap;
    ov.assetBase = assetBase;
    ov.assetFx = assetFx;
    ov.handles = createHandlesForOverlay(ov);

    applyAssetViewportStyle(ov);
    selectOverlay(id);

    placingId = id;

    let isDragging = false;
    let pointerOffset = { x: 0, y: 0 };

    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();

      selectOverlay(id);

      const rect = el.getBoundingClientRect();
      pointerOffset.x = e.clientX - (rect.left + rect.width / 2);
      pointerOffset.y = e.clientY - (rect.top + rect.height / 2);

      isDragging = true;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener("pointermove", (e) => {
      if (!isDragging) return;

      const stageRect = stage.getBoundingClientRect();
      const px = e.clientX - stageRect.left - pointerOffset.x;
      const py = e.clientY - stageRect.top - pointerOffset.y;
      const clamped = {
        x: Math.max(0, Math.min(stageRect.width, px)),
        y: Math.max(0, Math.min(stageRect.height, py)),
      };
      const norm = pxToStageNorm(clamped.x, clamped.y, stageRect.width, stageRect.height);

      ov.xN = clamp01(norm.nx);
      ov.yN = clamp01(norm.ny);

      ov.isPlacing = false;
      ov.el.classList.remove("placing");
      placingId = null;

      layoutOverlaysDom();
    });

    el.addEventListener("pointerup", (e) => {
      if (!isDragging) return;
      isDragging = false;
      try { el.releasePointerCapture(e.pointerId); } catch {}
    });

    return ov;
  }

  const ASSET_LIBRARY = [
    "logo_clube.png",
    "logo_clube_bar.png",
    "el_boy_01.png",
    "el_boy_02.png",
    "el_boy_03.png",
    "el_boy_04.png",
    "el_casal_01.png",
    "el_mina_01.png",
    "el_mina_02.png",
    "el_pixel_boy_01.png",
    "el_pixel_boy_02.png",
    "el_pixel_boy_03.png",
    "el_pixel_boy_04.png",
    "el_pixel_casal_01.png",
    "el_pixel_mina_01.png",
    "el_pixel_mina_02.png",
    "el_pixel_mina_03.png",
  ];

  function categorizeAsset(name) {
    const n = name.toLowerCase();
    if (n.startsWith("logo_")) return "logos";
    if (n.startsWith("el_pixel_")) return "pixel";
    if (n.startsWith("el_")) return "elements";
    return "outros";
  }

  function initAssetsUI() {
    if (!ui.assetsMount || state.assets.uiReady) return;

    const wrap = document.createElement("div");
    wrap.className = "assetsUi";

    const title = document.createElement("div");
    title.className = "assetsTitle";
    title.textContent = "Assets";

    const row = document.createElement("div");
    row.className = "assetsRow";

    const select = document.createElement("select");
    select.className = "assetsSelect";

    const groups = {};
    for (const f of ASSET_LIBRARY) {
      const g = categorizeAsset(f);
      groups[g] ||= [];
      groups[g].push(f);
    }

    for (const [g, files] of Object.entries(groups)) {
      const og = document.createElement("optgroup");
      og.label = g;
      files.forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f;
        opt.textContent = f;
        og.appendChild(opt);
      });
      select.appendChild(og);
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn small";
    btn.textContent = "Adicionar PNG";

    btn.addEventListener("click", () => {
      const filename = select.value;
      if (!filename) return;
      addAssetOverlay(filename);
    });

    row.appendChild(select);
    row.appendChild(btn);

    wrap.appendChild(title);
    wrap.appendChild(row);

    ui.assetsMount.appendChild(wrap);

    state.assets.uiReady = true;
    state.assets.selectEl = select;
    state.assets.addBtn = btn;
  }

  function exportPNG() {
    const out = document.createElement("canvas");
    out.width = Math.max(1, state.screenW);
    out.height = Math.max(1, state.screenH);
    const outCtx = out.getContext("2d", { alpha: true });

    const p = getParamsFromUI();
    const timeSec = state.paused ? state.pauseTimeSec : state.lastTimeSec;
    const lines = renderFrame(outCtx, out.width, out.height, timeSec, p, makeLayoutState(), false);
    drawOverlaysToCanvas(outCtx, lines, out.width, out.height);

    const link = document.createElement("a");
    link.href = out.toDataURL("image/png");
    link.download = "clube-frame.png";
    link.click();
  }

  let recorder = null;
  let recordedChunks = [];
  let recordStopTimer = null;

  function startRecording() {
    if (recorder) return;

    const fps = parseInt(ui.recFps.value || "60", 10);
    const stream = canvas.captureStream(fps);

    let mimeType = "";
    if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9")) {
      mimeType = "video/webm;codecs=vp9";
    } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8")) {
      mimeType = "video/webm;codecs=vp8";
    } else if (MediaRecorder.isTypeSupported("video/webm")) {
      mimeType = "video/webm";
    }

    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    recordedChunks = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: recorder?.mimeType || "video/webm" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "clube-rec.webm";
      link.click();
      URL.revokeObjectURL(url);

      recorder = null;
      recordedChunks = [];
      ui.recStart.disabled = false;
      ui.recStop.disabled = true;
    };

    recorder.start();
    ui.recStart.disabled = true;
    ui.recStop.disabled = false;

    const secs = parseInt(ui.recSeconds.value || "15", 10);
    clearTimeout(recordStopTimer);
    recordStopTimer = setTimeout(() => {
      stopRecording();
    }, secs * 1000);
  }

  function stopRecording() {
    clearTimeout(recordStopTimer);
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  function init() {
    setAspect(ui.aspect.value);
    generateBlocks(ui.complexity.value);
    bindEvents();
    updateSelectionUI();
    populatePaletteEditor();
    initAssetsUI();
    requestAnimationFrame(render);
  }

  function bindEvents() {
    window.addEventListener("resize", () => resizeCanvas());

    ui.aspect.addEventListener("change", () => setAspect(ui.aspect.value));

    ui.regen.addEventListener("click", () => {
      generateBlocks(ui.complexity.value);
      layoutScreen.smoothXs = null;
      layoutScreen.smoothYs = null;
      syncEditorUIToSelection();
      updateSelectionUI();
    });

    ui.reset.addEventListener("click", () => {
      ui.gridToggle.checked = true;
      ui.gridOpacity.value = "0.28";
      ui.aspect.value = "feed";
      ui.fitMode.value = "contain";
      ui.motionMode.value = "drift";

      ui.tintMotion.value = "none";
      ui.mediaTintMotion.value = "none";
      ui.overlayTintMotion.value = "none";
      ui.tintDuration.value = "2.8";
      ui.mediaTintOpacity.value = "0.26";
      ui.overlayTintOpacity.value = "0.22";

      ui.sceneMode.value = "none";
      ui.sceneDuration.value = "3.4";
      ui.paletteA.value = "azul";

      ui.speed.value = "1.0";
      ui.contrast.value = "1.0";
      ui.light.value = "1.0";
      ui.tilt3d.value = "0.35";
      ui.complexity.value = "9";

      ui.layoutMode.value = "morph";
      ui.layoutDir.value = "right";
      ui.layoutAmt.value = "0.35";
      ui.layoutSmooth.value = "0.72";

      ui.recSeconds.value = "15";
      ui.recFps.value = "60";
      ui.recRes.value = "1080";

      ui.assetTintMode.value = "original";
      ui.assetTint.value = "#ffffff";
      ui.assetOpacity.value = "1";

      state.paused = false;
      ui.pauseBtn.textContent = "Pausar";

      setAspect("feed");
      generateBlocks(9);

      state.media.clear();
      state.selectedBlockId = null;
      updateSelectionUI();

      layoutScreen.smoothXs = null;
      layoutScreen.smoothYs = null;

      populatePaletteEditor();
      clearAllOverlays();
    });

    ui.pauseBtn.addEventListener("click", () => togglePause());

    ui.cellPalette.addEventListener("change", () => populateColorList());

    ui.applyCellColor.addEventListener("click", () => {
      const id = state.selectedBlockId;
      if (!id) return;
      const b = getBlockById(id);
      if (!b) return;

      const color = ui.cellColor.value;
      state.media.delete(id);
      b.overrideMode = "solid";
      b.overrideColor = color;

      updateSelectionUI();
      syncEditorUIToSelection();
    });

    ui.autoCell.addEventListener("click", () => {
      const id = state.selectedBlockId;
      if (!id) return;
      const b = getBlockById(id);
      if (!b) return;

      b.overrideMode = "auto";
      b.overrideColor = null;

      updateSelectionUI();
      syncEditorUIToSelection();
    });

    ui.clearCell.addEventListener("click", () => {
      const id = state.selectedBlockId;
      if (!id) return;
      state.media.delete(id);
      updateSelectionUI();
    });

    canvas.addEventListener("click", (ev) => {
      if (!currentLines) return;

      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;

      const hit = state.blocks.find(b => {
        const r = blockToPx(b, currentLines);
        return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
      });

      state.selectedBlockId = hit ? hit.id : null;
      updateSelectionUI();
      syncEditorUIToSelection();

      if (!hit) deselectOverlay();
    });

    canvas.addEventListener("dragover", (ev) => ev.preventDefault());

    canvas.addEventListener("drop", (ev) => {
      ev.preventDefault();
      if (!currentLines) return;

      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;

      const hit = state.blocks.find(b => {
        const r = blockToPx(b, currentLines);
        return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
      });

      if (!hit) return;

      state.selectedBlockId = hit.id;
      updateSelectionUI();
      syncEditorUIToSelection();

      const file = ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (!file) return;
      setMediaForBlock(hit.id, file);
    });

    ui.exportPng.addEventListener("click", exportPNG);
    ui.recStart.addEventListener("click", startRecording);
    ui.recStop.addEventListener("click", stopRecording);

    ui.addText.addEventListener("click", () => addTextOverlay());
    ui.deleteText.addEventListener("click", () => deleteSelectedOverlay());
    ui.bringFront.addEventListener("click", () => bringOverlayFront());
    ui.sendBack.addEventListener("click", () => sendOverlayBack());

    ui.textFont.addEventListener("change", () => applyTextUiToSelected());
    ui.textSize.addEventListener("input", () => applyTextUiToSelected());
    ui.textColor.addEventListener("input", () => applyTextUiToSelected());
    ui.textOpacity.addEventListener("input", () => applyTextUiToSelected());
    ui.textTracking.addEventListener("input", () => applyTextUiToSelected());
    ui.textAlign.addEventListener("change", () => applyTextUiToSelected());
    ui.textBoxW.addEventListener("input", () => applyTextUiToSelected());
    ui.textLineH.addEventListener("input", () => applyTextUiToSelected());

    ui.assetTintMode.addEventListener("change", () => applyAssetUiToSelected());
    ui.assetTint.addEventListener("change", () => applyAssetUiToSelected());
    ui.assetOpacity.addEventListener("input", () => applyAssetUiToSelected());

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cancelPlacing();
      if ((e.key === "Backspace" || e.key === "Delete") && state.selectedOverlayId) {
        const ov = getOverlayById(state.selectedOverlayId);
        if (ov && ov.type === "text" && ov.isEditing) return;
        deleteSelectedOverlay();
      }
    });
  }

  let currentLines = null;

  function render(timeMs) {
    const rawTimeSec = timeMs / 1000;
    state.lastTimeSec = rawTimeSec;
    const timeSec = state.paused ? state.pauseTimeSec : rawTimeSec;

    const p = getParamsFromUI();
    currentLines = renderFrame(ctx, state.screenW, state.screenH, timeSec, p, layoutScreen, true);

    layoutOverlaysDom();
    requestAnimationFrame(render);
  }

  init();
})();