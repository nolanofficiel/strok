(() => {
  'use strict';

  /* ============================================================
     Constantes
     ============================================================ */
  const DOC_W = 1920;
  const DOC_H = 1200;
  const HISTORY_LIMIT = 20;
  const MAX_LAYERS = 8;
  const STORAGE_KEY = 'xpen-studio-v1';

  const PALETTE = [
    '#111827', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#22c55e',
    '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#78350f',
  ];

  const TOOLS = {
    pen:      { label: 'Stylo',      key: 'p', kind: 'round',  spacing: 0.16, flow: 1,    soft: 0,    sizePressure: [0.16, 1] },
    pencil:   { label: 'Crayon',     key: 'c', kind: 'grain',  spacing: 0.22, flow: 0.24,             sizePressure: [0.5, 1] },
    marker:   { label: 'Marqueur',   key: 'm', kind: 'nib',    spacing: 0.05, flow: 0.6,              sizePressure: [0.85, 1] },
    airbrush: { label: 'Aérographe', key: 'a', kind: 'spray',  spacing: 0.1,  flow: 0.03,             sizePressure: [0.9, 1] },
    eraser:   { label: 'Gomme',      key: 'e', kind: 'round',  spacing: 0.14, flow: 1,    soft: 0.3,  sizePressure: [0.35, 1], erase: true },
    picker:   { label: 'Pipette',    key: 'i', kind: 'picker' },
  };

  /* ============================================================
     DOM
     ============================================================ */
  const $ = (sel) => document.querySelector(sel);

  const view = $('#view');
  const vctx = view.getContext('2d');
  view.width = DOC_W;
  view.height = DOC_H;

  const stage = $('#stage');
  const wrap = $('#paperWrap');
  const ring = $('#cursorRing');

  // Tampon de trait (la ligne en cours de dessin)
  const strokeCanvas = document.createElement('canvas');
  strokeCanvas.width = DOC_W;
  strokeCanvas.height = DOC_H;
  const sctx = strokeCanvas.getContext('2d');

  // Tampon de calcul pour la gomme en direct
  const scratch = document.createElement('canvas');
  scratch.width = DOC_W;
  scratch.height = DOC_H;
  const xctx = scratch.getContext('2d');

  /* ============================================================
     État
     ============================================================ */
  const state = {
    tool: 'pen',
    color: '#1f2937',
    size: 16,
    opacity: 1,
    smoothing: 0.3,
    pressure: true,
    palmReject: true,
    layers: [],
    activeId: null,
    drawing: false,
    eraseMode: false,
  };

  let uid = 0;
  let stroke = null;
  let activePointerId = null;
  let lastPenTime = -1e9;
  let history = [];
  let hIndex = -1;
  let recent = [];

  /* ============================================================
     Outils couleur
     ============================================================ */
  function normalizeHex(str) {
    let s = String(str).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return '#' + s.toLowerCase();
  }

  function hexToRgb(hex) {
    const h = normalizeHex(hex) || '#000000';
    return [
      parseInt(h.slice(1, 3), 16),
      parseInt(h.slice(3, 5), 16),
      parseInt(h.slice(5, 7), 16),
    ];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  /* ============================================================
     Calques
     ============================================================ */
  function createLayer(name) {
    const canvas = document.createElement('canvas');
    canvas.width = DOC_W;
    canvas.height = DOC_H;
    const thumb = document.createElement('canvas');
    thumb.width = 72;
    thumb.height = 45;
    return {
      id: ++uid,
      name,
      canvas,
      ctx: canvas.getContext('2d'),
      thumb,
      visible: true,
      opacity: 1,
    };
  }

  const getLayer = (id) => state.layers.find((l) => l.id === id) || null;
  const activeLayer = () => getLayer(state.activeId);

  function updateThumb(layer) {
    const t = layer.thumb.getContext('2d');
    t.save();
    t.globalCompositeOperation = 'source-over';
    t.globalAlpha = 1;
    t.fillStyle = '#ffffff';
    t.fillRect(0, 0, 72, 45);
    t.imageSmoothingEnabled = true;
    t.drawImage(layer.canvas, 0, 0, 72, 45);
    t.restore();
  }

  function nextLayerName() {
    let n = 1;
    const names = new Set(state.layers.map((l) => l.name));
    while (names.has('Calque ' + n)) n++;
    return 'Calque ' + n;
  }

  function ensureActive() {
    if (!getLayer(state.activeId)) {
      state.activeId = state.layers.length ? state.layers[state.layers.length - 1].id : null;
    }
  }

  /* ============================================================
     Rendu
     ============================================================ */
  let renderQueued = false;

  function requestRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  function render() {
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.globalAlpha = 1;
    vctx.globalCompositeOperation = 'source-over';
    vctx.fillStyle = '#ffffff';
    vctx.fillRect(0, 0, DOC_W, DOC_H);

    for (const layer of state.layers) {
      if (!layer.visible) continue;
      const live = state.drawing && stroke && layer.id === stroke.layerId && layer.id === state.activeId;

      if (live && state.eraseMode) {
        // Copie du calque, gomme appliquée en direct dessus
        xctx.setTransform(1, 0, 0, 1, 0, 0);
        xctx.globalAlpha = 1;
        xctx.globalCompositeOperation = 'source-over';
        xctx.clearRect(0, 0, DOC_W, DOC_H);
        xctx.drawImage(layer.canvas, 0, 0);
        xctx.globalAlpha = state.opacity;
        xctx.globalCompositeOperation = 'destination-out';
        xctx.drawImage(strokeCanvas, 0, 0);
        xctx.globalAlpha = 1;
        xctx.globalCompositeOperation = 'source-over';

        vctx.globalAlpha = layer.opacity;
        vctx.drawImage(scratch, 0, 0);
        vctx.globalAlpha = 1;
      } else if (live) {
        vctx.globalAlpha = layer.opacity;
        vctx.drawImage(layer.canvas, 0, 0);
        vctx.globalAlpha = layer.opacity * state.opacity;
        vctx.drawImage(strokeCanvas, 0, 0);
        vctx.globalAlpha = 1;
      } else {
        vctx.globalAlpha = layer.opacity;
        vctx.drawImage(layer.canvas, 0, 0);
        vctx.globalAlpha = 1;
      }
    }
  }

  /* ============================================================
     Moteur de pinceaux
     ============================================================ */
  function stamp(x, y, p, cfg) {
    const size = state.size;
    const pr = cfg.sizePressure;
    const f = pr ? pr[0] + (pr[1] - pr[0]) * p : 1;
    const radius = Math.max(0.3, size * 0.5 * f);
    const s = stroke;
    const rgb = s.rgb;

    switch (cfg.kind) {
      case 'round': {
        sctx.globalAlpha = 1;
        if (cfg.soft > 0) {
          const inner = radius * (1 - cfg.soft);
          const g = sctx.createRadialGradient(x, y, Math.max(0, inner), x, y, radius);
          g.addColorStop(0, rgba(rgb, 1));
          g.addColorStop(1, rgba(rgb, 0));
          sctx.fillStyle = g;
        } else {
          sctx.fillStyle = s.color;
        }
        sctx.beginPath();
        sctx.arc(x, y, radius, 0, Math.PI * 2);
        sctx.fill();
        break;
      }

      case 'grain': {
        const dots = Math.max(3, Math.round(radius * 1.6));
        const baseR = Math.max(0.45, radius * 0.075);
        sctx.fillStyle = s.color;
        for (let i = 0; i < dots; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * radius;
          const dr = baseR * (0.45 + Math.random() * 0.9);
          sctx.globalAlpha = cfg.flow * (0.55 + Math.random() * 0.6);
          sctx.beginPath();
          sctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, dr, 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.globalAlpha = 1;
        break;
      }

      case 'nib': {
        const tilt = Math.max(-1, Math.min(1, (s.tilt || 0) / 60));
        sctx.save();
        sctx.translate(x, y);
        sctx.rotate(-Math.PI / 4 + tilt * 0.45);
        sctx.globalAlpha = cfg.flow;
        sctx.fillStyle = s.color;
        sctx.beginPath();
        sctx.ellipse(0, 0, radius * 1.12, Math.max(0.5, radius * 0.42), 0, 0, Math.PI * 2);
        sctx.fill();
        sctx.restore();
        break;
      }

      case 'spray': {
        const parts = 5;
        const spread = radius * 1.15;
        const rr = Math.max(1, radius * 0.45);
        for (let i = 0; i < parts; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * spread;
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d;
          const g = sctx.createRadialGradient(px, py, 0, px, py, rr);
          g.addColorStop(0, rgba(rgb, cfg.flow));
          g.addColorStop(1, rgba(rgb, 0));
          sctx.fillStyle = g;
          sctx.beginPath();
          sctx.arc(px, py, rr, 0, Math.PI * 2);
          sctx.fill();
        }
        break;
      }

      default:
        break;
    }
  }

  function pointFromEvent(e) {
    const r = view.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * DOC_W;
    const y = ((e.clientY - r.top) / r.height) * DOC_H;
    let p = 1;
    if (state.pressure && e.pointerType === 'pen') {
      p = e.pressure;
      if (!(p > 0)) p = 0.5;
      p = Math.min(1, Math.max(0.02, p));
    }
    return { x, y, p };
  }

  function beginStroke(e) {
    const cfg = TOOLS[state.tool];
    const layer = activeLayer();
    if (!layer) return;

    if (!layer.visible) {
      layer.visible = true;
      refreshLayers();
    }

    const pt = pointFromEvent(e);
    state.drawing = true;
    state.eraseMode = !!cfg.erase;

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, DOC_W, DOC_H);

    stroke = {
      cfg,
      layerId: layer.id,
      color: cfg.erase ? '#000000' : state.color,
      rgb: cfg.erase ? [0, 0, 0] : hexToRgb(state.color),
      tilt: e.tiltX || 0,
      px: pt.x,
      py: pt.y,
      pp: pt.p,
      sx: pt.x,
      sy: pt.y,
      sp: pt.p,
      raw: pt,
      acc: 0,
    };

    stamp(pt.x, pt.y, pt.p, cfg);
    updatePressure(pt.p);
    requestRender();
  }

  function extendTo(tx, ty, p, smooth) {
    const s = stroke;
    if (!s) return;

    let nx = tx;
    let ny = ty;
    let np = p;

    if (smooth) {
      const a = 1 - state.smoothing * 0.9;
      s.sx += (tx - s.sx) * a;
      s.sy += (ty - s.sy) * a;
      s.sp += (p - s.sp) * a;
      nx = s.sx;
      ny = s.sy;
      np = s.sp;
    } else {
      s.sx = nx;
      s.sy = ny;
      s.sp = np;
    }

    s.raw = { x: tx, y: ty, p };

    const dx = nx - s.px;
    const dy = ny - s.py;
    const dist = Math.hypot(dx, dy);
    const cfg = s.cfg;

    if (dist > 0.0001) {
      const spacing = Math.max(0.6, state.size * cfg.spacing * 0.5);
      let pos = spacing - s.acc;
      if (pos > dist) {
        s.acc += dist;
      } else {
        while (pos <= dist) {
          const f = pos / dist;
          stamp(s.px + dx * f, s.py + dy * f, s.pp + (np - s.pp) * f, cfg);
          pos += spacing;
        }
        s.acc = dist - (pos - spacing);
        if (s.acc >= spacing || s.acc < 0) s.acc = 0;
      }
    }

    s.px = nx;
    s.py = ny;
    s.pp = np;
  }

  function endStroke() {
    const s = stroke;
    if (!s) {
      state.drawing = false;
      return;
    }

    const layer = getLayer(s.layerId);
    if (layer) {
      const ctx = layer.ctx;
      ctx.save();
      ctx.globalAlpha = state.opacity;
      ctx.globalCompositeOperation = s.cfg.erase ? 'destination-out' : 'source-over';
      ctx.drawImage(strokeCanvas, 0, 0);
      ctx.restore();

      updateThumb(layer);
      const after = ctx.getImageData(0, 0, DOC_W, DOC_H);
      pushHistory({ type: 'pixel', layerId: layer.id, after });
    }

    sctx.clearRect(0, 0, DOC_W, DOC_H);
    stroke = null;
    state.drawing = false;
    state.eraseMode = false;
    updatePressure(0);

    if (!s.cfg.erase) addRecent(state.color);
    updateHistoryButtons();
    requestRender();
  }

  /* ============================================================
     Événements pointeur (souris, stylet, tactile)
     ============================================================ */
  function onPointerDown(e) {
    const now = performance.now();
    if (e.pointerType === 'pen') lastPenTime = now;

    // Rejet de la paume : on ignore le doigt juste après un passage du stylet
    if (e.pointerType === 'touch' && state.palmReject && now - lastPenTime < 1500) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.drawing) return;

    const cfg = TOOLS[state.tool];
    if (cfg.kind === 'picker') {
      e.preventDefault();
      pickColor(e);
      return;
    }

    if (!activeLayer()) return;
    e.preventDefault();
    activePointerId = e.pointerId;
    try {
      view.setPointerCapture(e.pointerId);
    } catch (_) { /* ignore */ }
    beginStroke(e);
  }

  function onPointerMove(e) {
    if (e.pointerType === 'pen') lastPenTime = performance.now();

    updateCursor(e);

    if (e.pointerType === 'pen' && !state.drawing) {
      const p = e.pressure > 0 ? Math.min(1, Math.max(0.02, e.pressure)) : 0;
      if (p > 0) updatePressure(p);
    }

    if (!state.drawing || e.pointerId !== activePointerId || !stroke) return;
    e.preventDefault();

    let evs = [];
    if (typeof e.getCoalescedEvents === 'function') {
      try {
        evs = e.getCoalescedEvents() || [];
      } catch (_) {
        evs = [];
      }
    }
    if (!evs.length) evs = [e];

    for (const ev of evs) {
      if (ev.tiltX !== undefined) stroke.tilt = ev.tiltX;
      const pt = pointFromEvent(ev);
      extendTo(pt.x, pt.y, pt.p, true);
    }

    requestRender();
  }

  function onPointerUp(e) {
    if (!state.drawing || e.pointerId !== activePointerId || !stroke) return;
    const pt = pointFromEvent(e);
    // Termine la ligne exactement sous le stylet (le lissage crée un léger retard)
    extendTo(pt.x, pt.y, stroke.sp, false);
    endStroke();
    activePointerId = null;
  }

  function pickColor(e) {
    const r = view.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * DOC_W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * DOC_H);
    if (x < 0 || y < 0 || x >= DOC_W || y >= DOC_H) return;
    render();
    const d = vctx.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(d[0], d[1], d[2]);
    setColor(hex);
    addRecent(hex);
  }

  function updateCursor(e) {
    if (e.pointerType === 'touch') return;
    if (TOOLS[state.tool].kind === 'picker') {
      ring.style.display = 'none';
      return;
    }
    const rect = wrap.getBoundingClientRect();
    ring.style.display = 'block';
    ring.style.left = e.clientX - rect.left + 'px';
    ring.style.top = e.clientY - rect.top + 'px';
  }

  function updateRingSize() {
    const rect = wrap.getBoundingClientRect();
    const scale = rect.width / DOC_W;
    const d = Math.max(7, state.size * scale);
    ring.style.width = d + 'px';
    ring.style.height = d + 'px';
  }

  function updatePressure(p) {
    const bar = $('#pressureBar');
    if (bar) bar.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
  }

  /* ============================================================
     Historique (annuler / rétablir)
     ============================================================ */
  function pushHistory(entry) {
    history.splice(hIndex + 1);
    history.push(entry);
    if (history.length > HISTORY_LIMIT) history.shift();
    hIndex = history.length - 1;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    $('#undoBtn').disabled = hIndex < 0 || state.drawing;
    $('#redoBtn').disabled = hIndex >= history.length - 1 || state.drawing;
  }

  function applySnapshot(layer, snap) {
    if (snap) layer.ctx.putImageData(snap, 0, 0);
    else layer.ctx.clearRect(0, 0, DOC_W, DOC_H);
    updateThumb(layer);
  }

  function undo() {
    if (state.drawing || hIndex < 0) return;
    const entry = history[hIndex];
    hIndex--;

    if (entry.type === 'pixel') {
      const layer = getLayer(entry.layerId);
      if (layer) {
        let snap = null;
        for (let j = hIndex; j >= 0; j--) {
          const x = history[j];
          if (x.type === 'pixel' && x.layerId === entry.layerId) {
            snap = x.after;
            break;
          }
        }
        applySnapshot(layer, snap);
      }
    } else if (entry.type === 'layer-add') {
      const i = state.layers.findIndex((l) => l.id === entry.layer.id);
      if (i >= 0) state.layers.splice(i, 1);
      ensureActive();
    } else if (entry.type === 'layer-remove') {
      state.layers.splice(Math.min(entry.index, state.layers.length), 0, entry.layer);
      state.activeId = entry.layer.id;
      ensureActive();
    }

    afterHistoryChange();
  }

  function redo() {
    if (state.drawing || hIndex >= history.length - 1) return;
    const entry = history[++hIndex];

    if (entry.type === 'pixel') {
      const layer = getLayer(entry.layerId);
      if (layer) applySnapshot(layer, entry.after);
    } else if (entry.type === 'layer-add') {
      state.layers.splice(Math.min(entry.index, state.layers.length), 0, entry.layer);
      state.activeId = entry.layer.id;
      ensureActive();
    } else if (entry.type === 'layer-remove') {
      const i = state.layers.findIndex((l) => l.id === entry.layer.id);
      if (i >= 0) state.layers.splice(i, 1);
      ensureActive();
    }

    afterHistoryChange();
  }

  function afterHistoryChange() {
    updateHistoryButtons();
    refreshLayers();
    render();
  }

  /* ============================================================
     Calques (actions)
     ============================================================ */
  function addLayer() {
    if (state.layers.length >= MAX_LAYERS || state.drawing) return;
    const idx = state.layers.findIndex((l) => l.id === state.activeId);
    const layer = createLayer(nextLayerName());
    updateThumb(layer);
    state.layers.splice(idx + 1, 0, layer);
    state.activeId = layer.id;
    pushHistory({ type: 'layer-add', layer, index: idx + 1 });
    refreshLayers();
    render();
  }

  function deleteActiveLayer() {
    if (state.layers.length <= 1 || state.drawing) return;
    const idx = state.layers.findIndex((l) => l.id === state.activeId);
    if (idx < 0) return;
    const layer = state.layers.splice(idx, 1)[0];
    state.activeId = state.layers[Math.max(0, idx - 1)].id;
    pushHistory({ type: 'layer-remove', layer, index: idx });
    refreshLayers();
    render();
  }

  function clearActiveLayer() {
    if (state.drawing) return;
    const layer = activeLayer();
    if (!layer) return;
    layer.ctx.clearRect(0, 0, DOC_W, DOC_H);
    updateThumb(layer);
    pushHistory({ type: 'pixel', layerId: layer.id, after: null });
    render();
  }

  /* ============================================================
     Interface : calques
     ============================================================ */
  function setSliderFill(el) {
    const min = Number(el.min || 0);
    const max = Number(el.max || 100);
    const val = Number(el.value);
    const p = max > min ? ((val - min) / (max - min)) * 100 : 0;
    el.style.background = `linear-gradient(90deg, #7c8cff 0%, #a78bfa ${p}%, #1a2030 ${p}%)`;
  }

  function refreshLayers() {
    const list = $('#layerList');
    list.innerHTML = '';

    for (let i = state.layers.length - 1; i >= 0; i--) {
      const layer = state.layers[i];
      const row = document.createElement('div');
      row.className = 'layer-row' + (layer.id === state.activeId ? ' active' : '') + (layer.visible ? '' : ' hidden');

      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'eye';
      eye.title = layer.visible ? 'Masquer' : 'Afficher';
      eye.innerHTML = `<svg class="icon"><use href="#${layer.visible ? 'i-eye' : 'i-eye-off'}"/></svg>`;
      eye.addEventListener('click', (ev) => {
        ev.stopPropagation();
        layer.visible = !layer.visible;
        refreshLayers();
        render();
      });

      const thumb = document.createElement('canvas');
      thumb.className = 'thumb';
      thumb.width = 72;
      thumb.height = 45;
      thumb.getContext('2d').drawImage(layer.thumb, 0, 0);

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = layer.name;

      row.append(eye, thumb, name);
      row.addEventListener('click', () => {
        state.activeId = layer.id;
        refreshLayers();
      });
      list.appendChild(row);
    }

    $('#addLayerBtn').disabled = state.layers.length >= MAX_LAYERS;
    $('#delLayerBtn').disabled = state.layers.length <= 1;

    const active = activeLayer();
    const op = active ? Math.round(active.opacity * 100) : 100;
    const slider = $('#layerOpacity');
    slider.value = op;
    $('#layerOpacityVal').textContent = op + ' %';
    setSliderFill(slider);
  }

  /* ============================================================
     Interface : couleur
     ============================================================ */
  function setColor(hex) {
    const n = normalizeHex(hex);
    if (!n) return false;
    state.color = n;
    syncColorUI();
    saveSettings();
    return true;
  }

  function syncColorUI() {
    const c = state.color;
    $('#colorPicker').value = c;
    const hex = $('#hexInput');
    if (document.activeElement !== hex) hex.value = c.toUpperCase();
    document.querySelectorAll('#swatches .swatch, #recent .swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.color === c);
    });
  }

  function makeSwatch(color) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (color === state.color ? ' active' : '');
    b.style.background = color;
    b.dataset.color = color;
    b.title = color.toUpperCase();
    b.addEventListener('click', () => setColor(color));
    return b;
  }

  function renderRecent() {
    const box = $('#recent');
    box.innerHTML = '';
    if (!recent.length) {
      const s = document.createElement('span');
      s.className = 'recent-empty';
      s.textContent = 'Les couleurs utilisées apparaissent ici.';
      box.appendChild(s);
      return;
    }
    for (const c of recent) box.appendChild(makeSwatch(c));
  }

  function addRecent(color) {
    if (!color) return;
    if (recent[0] === color) return;
    recent = [color, ...recent.filter((c) => c !== color)].slice(0, 8);
    renderRecent();
    saveSettings();
  }

  /* ============================================================
     Outils
     ============================================================ */
  function selectTool(tool) {
    if (!TOOLS[tool] || state.drawing) return;
    state.tool = tool;
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    const cfg = TOOLS[tool];
    view.style.cursor = cfg.kind === 'picker' ? 'crosshair' : 'none';
    if (cfg.kind === 'picker') ring.style.display = 'none';
    saveSettings();
  }

  function setSize(n) {
    state.size = Math.min(120, Math.max(1, Math.round(n)));
    const size = $('#sizeRange');
    size.value = state.size;
    $('#sizeVal').textContent = state.size + ' px';
    setSliderFill(size);
    updateRingSize();
    saveSettings();
  }

  /* ============================================================
     Export PNG
     ============================================================ */
  function exportPNG() {
    const out = document.createElement('canvas');
    out.width = DOC_W;
    out.height = DOC_H;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, DOC_W, DOC_H);
    for (const layer of state.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(layer.canvas, 0, 0);
    }
    ctx.globalAlpha = 1;

    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dessin-xpen.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  /* ============================================================
     Mise en page
     ============================================================ */
  function fitPaper() {
    const pad = window.innerWidth < 640 ? 16 : 40;
    const sw = Math.max(120, stage.clientWidth - pad);
    const sh = Math.max(80, stage.clientHeight - pad);
    const scale = Math.min(sw / DOC_W, sh / DOC_H);
    wrap.style.width = Math.floor(DOC_W * scale) + 'px';
    wrap.style.height = Math.floor(DOC_H * scale) + 'px';
    updateRingSize();
  }

  /* ============================================================
     Réglages sauvegardés
     ============================================================ */
  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tool: state.tool,
        color: state.color,
        size: state.size,
        opacity: state.opacity,
        smoothing: state.smoothing,
        pressure: state.pressure,
        palmReject: state.palmReject,
        recent,
      }));
    } catch (_) { /* ignore */ }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      if (TOOLS[d.tool]) state.tool = d.tool;
      if (normalizeHex(d.color)) state.color = normalizeHex(d.color);
      if (Number.isFinite(d.size)) state.size = Math.min(120, Math.max(1, d.size));
      if (Number.isFinite(d.opacity)) state.opacity = Math.min(1, Math.max(0.01, d.opacity));
      if (Number.isFinite(d.smoothing)) state.smoothing = Math.min(1, Math.max(0, d.smoothing));
      if (typeof d.pressure === 'boolean') state.pressure = d.pressure;
      if (typeof d.palmReject === 'boolean') state.palmReject = d.palmReject;
      if (Array.isArray(d.recent)) {
        recent = d.recent.filter((c) => normalizeHex(c)).map(normalizeHex).slice(0, 8);
      }
    } catch (_) { /* ignore */ }
  }

  function syncControls() {
    const size = $('#sizeRange');
    size.value = state.size;
    $('#sizeVal').textContent = state.size + ' px';
    setSliderFill(size);

    const op = $('#opacityRange');
    op.value = Math.round(state.opacity * 100);
    $('#opacityVal').textContent = op.value + ' %';
    setSliderFill(op);

    const sm = $('#smoothRange');
    sm.value = Math.round(state.smoothing * 100);
    $('#smoothVal').textContent = sm.value + ' %';
    setSliderFill(sm);

    $('#pressureToggle').checked = state.pressure;
    $('#palmToggle').checked = state.palmReject;

    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === state.tool);
    });
    view.style.cursor = TOOLS[state.tool].kind === 'picker' ? 'crosshair' : 'none';
    syncColorUI();
  }

  /* ============================================================
     Clavier
     ============================================================ */
  function onKeyDown(e) {
    const t = e.target;
    const typing = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox'));
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && key === 's') {
      e.preventDefault();
      exportPNG();
      return;
    }
    if (typing || mod || e.altKey) return;

    if (key === '[') {
      setSize(state.size - (state.size > 20 ? 4 : 1));
      return;
    }
    if (key === ']') {
      setSize(state.size + (state.size >= 20 ? 4 : 1));
      return;
    }
    for (const [id, cfg] of Object.entries(TOOLS)) {
      if (cfg.key === key) {
        selectTool(id);
        return;
      }
    }
  }

  /* ============================================================
     Liaisons
     ============================================================ */
  function bindUI() {
    document.querySelectorAll('.tool').forEach((btn) => {
      btn.addEventListener('click', () => selectTool(btn.dataset.tool));
    });

    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#clearBtn').addEventListener('click', clearActiveLayer);
    $('#exportBtn').addEventListener('click', exportPNG);
    $('#fullBtn').addEventListener('click', toggleFullscreen);
    $('#panelToggle').addEventListener('click', () => $('#app').classList.toggle('panel-open'));

    $('#colorPicker').addEventListener('input', (e) => setColor(e.target.value));
    const hex = $('#hexInput');
    hex.addEventListener('change', () => {
      if (!setColor(hex.value)) hex.value = state.color.toUpperCase();
    });
    hex.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') hex.blur();
    });
    hex.addEventListener('blur', () => {
      hex.value = state.color.toUpperCase();
    });

    const size = $('#sizeRange');
    size.addEventListener('input', () => setSize(Number(size.value)));

    const op = $('#opacityRange');
    op.addEventListener('input', () => {
      state.opacity = Number(op.value) / 100;
      $('#opacityVal').textContent = op.value + ' %';
      setSliderFill(op);
      saveSettings();
    });

    const sm = $('#smoothRange');
    sm.addEventListener('input', () => {
      state.smoothing = Number(sm.value) / 100;
      $('#smoothVal').textContent = sm.value + ' %';
      setSliderFill(sm);
      saveSettings();
    });

    $('#pressureToggle').addEventListener('change', (e) => {
      state.pressure = e.target.checked;
      saveSettings();
    });
    $('#palmToggle').addEventListener('change', (e) => {
      state.palmReject = e.target.checked;
      saveSettings();
    });

    $('#addLayerBtn').addEventListener('click', addLayer);
    $('#delLayerBtn').addEventListener('click', deleteActiveLayer);
    const lop = $('#layerOpacity');
    lop.addEventListener('input', () => {
      const layer = activeLayer();
      if (!layer) return;
      layer.opacity = Number(lop.value) / 100;
      $('#layerOpacityVal').textContent = lop.value + ' %';
      setSliderFill(lop);
      render();
    });

    view.addEventListener('pointerdown', onPointerDown);
    view.addEventListener('pointermove', onPointerMove);
    view.addEventListener('pointerup', onPointerUp);
    view.addEventListener('pointercancel', onPointerUp);
    view.addEventListener('lostpointercapture', (e) => {
      if (state.drawing && e.pointerId === activePointerId) onPointerUp(e);
    });
    view.addEventListener('pointerleave', () => {
      ring.style.display = 'none';
    });
    view.addEventListener('pointerenter', (e) => updateCursor(e));
    view.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', fitPaper);
  }

  /* ============================================================
     Démarrage
     ============================================================ */
  function init() {
    loadSettings();

    const first = createLayer('Calque 1');
    updateThumb(first);
    state.layers.push(first);
    state.activeId = first.id;

    const sw = $('#swatches');
    for (const c of PALETTE) sw.appendChild(makeSwatch(c));
    renderRecent();

    syncControls();
    refreshLayers();
    bindUI();

    fitPaper();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(fitPaper).observe(stage);
    }

    render();
    updateHistoryButtons();
  }

  init();
})();
