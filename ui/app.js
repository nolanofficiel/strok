(() => {
  'use strict';

  /* ============================================================
     Constantes
     ============================================================ */
  const DEFAULT_W = 1920;
  const DEFAULT_H = 1200;
  let DW = DEFAULT_W;
  let DH = DEFAULT_H;
  const HISTORY_LIMIT = 20;
  const MAX_LAYERS = 8;
  const STORAGE_KEY = 'xpen-studio-v1';
  const PACKS_KEY = 'strok-brush-packs-v1';
  const BRUSH_PAGE_URL = 'https://nolanofficiel.github.io/strok/brushes/';
  const BRUSH_CATALOG_URL = BRUSH_PAGE_URL + 'index.json';
  const BRUSH_KINDS = ['round', 'grain', 'nib', 'spray', 'water', 'bristle'];
  const GROUP_ICONS = ['i-pen', 'i-pencil', 'i-brush', 'i-marker', 'i-water', 'i-texture', 'i-spray', 'i-eraser', 'i-picker'];

  const DEFAULT_PALETTES = [
    {
      name: 'Par défaut',
      colors: ['#111827', '#ffffff', '#ef4444', '#f97316', '#f59e0b', '#22c55e',
        '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#78350f'],
    },
    {
      name: 'Vives',
      colors: ['#ff0000', '#ff7f00', '#ffd400', '#7bd400', '#00c853', '#00c2a8',
        '#00b0ff', '#2f6bff', '#6a3dff', '#c026d3', '#ff2d87', '#8b1e1e'],
    },
    {
      name: 'Pastel',
      colors: ['#ffd6e0', '#ffe5c2', '#fff5b8', '#d9f7c4', '#c8f1e4', '#c9e8ff',
        '#d6dcff', '#e6d4ff', '#f3d1f5', '#f5e1d3', '#e8e8e8', '#fafafa'],
    },
    {
      name: 'Peaux et terres',
      colors: ['#fde3d3', '#f5c9ac', '#e0a785', '#c68664', '#9c6444', '#73472f',
        '#4d2e1f', '#d9b382', '#b88a55', '#8c6239', '#5c3d21', '#2e1f14'],
    },
    {
      name: 'Gris',
      colors: ['#000000', '#1a1a1a', '#333333', '#4d4d4d', '#666666', '#808080',
        '#999999', '#b3b3b3', '#cccccc', '#e6e6e6', '#f2f2f2', '#ffffff'],
    },
  ];
  const WHEEL_SIZE = 176;

  // Familles d'outils (barre de gauche)
  const GROUPS = {
    pen:      { label: 'Stylo',      key: 'p', icon: 'i-pen' },
    pencil:   { label: 'Crayon',     key: 'c', icon: 'i-pencil' },
    brush:    { label: 'Pinceaux',   key: 'b', icon: 'i-brush' },
    marker:   { label: 'Marqueur',   key: 'm', icon: 'i-marker' },
    water:    { label: 'Aquarelle',  key: 'w', icon: 'i-water' },
    texture:  { label: 'Texture',    key: 't', icon: 'i-texture' },
    airbrush: { label: 'Aérographe', key: 'a', icon: 'i-spray' },
    eraser:   { label: 'Gomme',      key: 'e', icon: 'i-eraser' },
    blend:    { label: 'Mélangeur',  key: 'h', icon: 'i-smudge' },
    fill:     { label: 'Remplir',    key: 'f', icon: 'i-fill' },
    gradient: { label: 'Dégradé',    key: 'g', icon: 'i-gradient' },
    shape:    { label: 'Formes',     key: 'u', icon: 'i-shape' },
    select:   { label: 'Sélection',  key: 's', icon: 'i-select' },
    picker:   { label: 'Pipette',    key: 'i', icon: 'i-picker' },
  };

  // Modes de fusion des calques (comme dans Clip Studio Paint)
  const BLEND_MODES = [
    ['normal', 'Normal'],
    ['multiply', 'Produit'],
    ['screen', 'Écran'],
    ['overlay', 'Superposition'],
    ['softlight', 'Lumière douce'],
    ['hardlight', 'Lumière forte'],
    ['add', 'Ajouter'],
    ['darken', 'Obscurcir'],
    ['lighten', 'Éclaircir'],
    ['colordodge', 'Densité couleur +'],
    ['colorburn', 'Densité couleur -'],
    ['difference', 'Différence'],
    ['exclusion', 'Exclusion'],
    ['hue', 'Teinte'],
    ['saturation', 'Saturation'],
    ['color', 'Couleur'],
    ['luminosity', 'Luminosité'],
  ];
  const BLEND_OPS = {
    normal: 'source-over',
    multiply: 'multiply',
    screen: 'screen',
    overlay: 'overlay',
    softlight: 'soft-light',
    hardlight: 'hard-light',
    add: 'lighter',
    darken: 'darken',
    lighten: 'lighten',
    colordodge: 'color-dodge',
    colorburn: 'color-burn',
    difference: 'difference',
    exclusion: 'exclusion',
    hue: 'hue',
    saturation: 'saturation',
    color: 'color',
    luminosity: 'luminosity',
  };

  // Pinceaux : chaque famille a plusieurs variantes
  const TOOLS = {
    pen:           { group: 'pen',      label: 'Stylo fin',         kind: 'round', spacing: 0.16, flow: 1,    soft: 0,    sizePressure: [0.16, 1] },
    pen_gel:       { group: 'pen',      label: 'Stylo gel',         kind: 'round', spacing: 0.08, flow: 1,    soft: 0,    sizePressure: [0.35, 1] },
    pen_brush:     { group: 'pen',      label: 'Stylo pinceau',     kind: 'round', spacing: 0.1,  flow: 1,    soft: 0.14, taper: 0.5, sizePressure: [0.08, 1] },
    pen_tech:      { group: 'pen',      label: 'Stylo technique',   kind: 'round', spacing: 0.1,  flow: 1,    soft: 0,    sizePressure: [0.92, 1] },
    pen_ink:       { group: 'pen',      label: 'Plume',             kind: 'nib',   spacing: 0.05, flow: 0.9,              sizePressure: [0.25, 1] },

    pencil_hb:     { group: 'pencil',   label: 'Crayon HB',         kind: 'grain', spacing: 0.16, flow: 0.18,             sizePressure: [0.5, 1] },
    pencil:        { group: 'pencil',   label: 'Crayon 2B',         kind: 'grain', spacing: 0.22, flow: 0.28,             sizePressure: [0.5, 1] },
    pencil_6b:     { group: 'pencil',   label: 'Crayon 6B',         kind: 'grain', spacing: 0.26, flow: 0.44,             sizePressure: [0.45, 1] },
    pencil_pastel: { group: 'pencil',   label: 'Crayon pastel',     kind: 'grain', spacing: 0.3,  flow: 0.55, dotBase: 0.1, sizePressure: [0.4, 1] },
    pencil_color:  { group: 'pencil',   label: 'Crayon de couleur', kind: 'grain', spacing: 0.18, flow: 0.34,             sizePressure: [0.35, 1] },
    pencil_lead:   { group: 'pencil',   label: 'Portemine',         kind: 'grain', spacing: 0.1,  flow: 0.36, dotBase: 0.05, sizePressure: [0.8, 1] },

    brush_round:   { group: 'brush',    label: 'Pinceau rond',      kind: 'round',   spacing: 0.1,  flow: 1,    soft: 0.04, taper: 0.6, sizePressure: [0.1, 1] },
    brush_thin:    { group: 'brush',    label: 'Pinceau fin',       kind: 'round',   spacing: 0.08, flow: 1,    soft: 0,    taper: 0.9, sizePressure: [0.06, 1] },
    brush_flat:    { group: 'brush',    label: 'Brosse plate',      kind: 'bristle', spacing: 0.12, flow: 0.6,  angle: 0, sizePressure: [0.55, 1] },
    brush_dry:     { group: 'brush',    label: 'Brosse sèche',      kind: 'bristle', spacing: 0.2,  flow: 0.32, angle: 0, jitter: 0.1, sizePressure: [0.5, 1] },
    brush_hair:    { group: 'brush',    label: 'Brosse à poils fins', kind: 'bristle', spacing: 0.07, flow: 0.55, angle: 0, sizePressure: [0.4, 1] },
    brush_ink:     { group: 'brush',    label: "Pinceau à l'encre", kind: 'round',   spacing: 0.09, flow: 1,    soft: 0.02, taper: 1.1, sizePressure: [0.05, 1] },

    marker:        { group: 'marker',   label: 'Marqueur',          kind: 'nib',   spacing: 0.05, flow: 0.6,              sizePressure: [0.85, 1] },
    marker_large:  { group: 'marker',   label: 'Marqueur large',    kind: 'nib',   spacing: 0.05, flow: 0.75,             sizePressure: [0.95, 1] },
    highlighter:   { group: 'marker',   label: 'Surligneur',        kind: 'nib',   spacing: 0.05, flow: 0.3,              sizePressure: [1, 1] },

    water:         { group: 'water',    label: 'Aquarelle douce',   kind: 'water', spacing: 0.18, flow: 0.1,              sizePressure: [0.6, 1] },
    water_wet:     { group: 'water',    label: 'Aquarelle humide',  kind: 'water', spacing: 0.12, flow: 0.07,             sizePressure: [0.7, 1] },
    water_wash:    { group: 'water',    label: 'Lavis large',       kind: 'water', spacing: 0.22, flow: 0.055,            sizePressure: [0.9, 1] },
    water_flat:    { group: 'water',    label: 'Pinceau à eau',     kind: 'water', spacing: 0.16, flow: 0.09,             sizePressure: [0.8, 1] },
    water_splash:  { group: 'water',    label: 'Éclaboussures',     kind: 'spray', spacing: 0.16, flow: 0.06, spread: 1.3, sizePressure: [0.9, 1] },

    charcoal_soft: { group: 'texture',  label: 'Fusain doux',       kind: 'grain', spacing: 0.24, flow: 0.2,  dotBase: 0.11, jitter: 0.12, sizePressure: [0.4, 1] },
    charcoal_hard: { group: 'texture',  label: 'Fusain dur',        kind: 'grain', spacing: 0.18, flow: 0.34, dotBase: 0.07, jitter: 0.08, sizePressure: [0.5, 1] },
    pastel_dry:    { group: 'texture',  label: 'Pastel sec',        kind: 'grain', spacing: 0.28, flow: 0.4,  dotBase: 0.14, jitter: 0.1,  sizePressure: [0.35, 1] },
    chalk:         { group: 'texture',  label: 'Craie',             kind: 'grain', spacing: 0.26, flow: 0.5,  dotBase: 0.12, jitter: 0.08, sizePressure: [0.5, 1] },
    sponge:        { group: 'texture',  label: 'Éponge',            kind: 'grain', spacing: 0.34, flow: 0.28, dotBase: 0.2,  jitter: 0.25, sizePressure: [0.7, 1] },

    airbrush:      { group: 'airbrush', label: 'Aérographe doux',   kind: 'spray', spacing: 0.1,  flow: 0.03,  spread: 1.15, sizePressure: [0.9, 1] },
    airbrush_fine: { group: 'airbrush', label: 'Aérographe fin',    kind: 'spray', spacing: 0.08, flow: 0.05,  spread: 0.8,  sizePressure: [0.9, 1] },
    airbrush_large:{ group: 'airbrush', label: 'Aérographe large',  kind: 'spray', spacing: 0.12, flow: 0.025, spread: 1.5,  sizePressure: [0.9, 1] },

    eraser:        { group: 'eraser',   label: 'Gomme douce',       kind: 'round', spacing: 0.14, flow: 1,    soft: 0.3,  sizePressure: [0.35, 1], erase: true },
    eraser_hard:   { group: 'eraser',   label: 'Gomme dure',        kind: 'round', spacing: 0.12, flow: 1,    soft: 0,    sizePressure: [0.3, 1],  erase: true },
    eraser_soft:   { group: 'eraser',   label: 'Gomme floue',       kind: 'round', spacing: 0.15, flow: 1,    soft: 0.7,  sizePressure: [0.35, 1], erase: true },

    smudge:        { group: 'blend',    label: 'Mélangeur',         kind: 'smudge', strength: 0.5, sizePressure: [0.5, 1] },
    smudge_soft:   { group: 'blend',    label: 'Doigt doux',        kind: 'smudge', strength: 0.3, sizePressure: [0.5, 1] },
    smudge_strong: { group: 'blend',    label: 'Étirer la couleur', kind: 'smudge', strength: 0.8, sizePressure: [0.5, 1] },

    fill:          { group: 'fill',     label: 'Remplir (pot de peinture)', kind: 'fill' },

    gradient_linear: { group: 'gradient', label: 'Dégradé linéaire', kind: 'gradient' },
    gradient_radial: { group: 'gradient', label: 'Dégradé radial',   kind: 'gradient', radial: true },

    shape_line:       { group: 'shape', label: 'Ligne droite',    kind: 'shape', shape: 'line' },
    shape_rect:       { group: 'shape', label: 'Rectangle',       kind: 'shape', shape: 'rect' },
    shape_rect_fill:  { group: 'shape', label: 'Rectangle plein', kind: 'shape', shape: 'rectfill' },
    shape_ellipse:    { group: 'shape', label: 'Ellipse',         kind: 'shape', shape: 'ellipse' },
    shape_ellipse_fill: { group: 'shape', label: 'Ellipse pleine', kind: 'shape', shape: 'ellipsefill' },

    select_rect:   { group: 'select',   label: 'Sélection rectangle', kind: 'select' },

    picker:        { group: 'picker',   label: 'Pipette',           kind: 'picker' },
  };

  function groupTools(group) {
    return Object.keys(TOOLS).filter((id) => TOOLS[id].group === group);
  }

  /* ============================================================
     DOM
     ============================================================ */
  const $ = (sel) => document.querySelector(sel);

  const view = $('#view');
  const vctx = view.getContext('2d');
  view.width = DW;
  view.height = DH;

  const stage = $('#stage');
  const wrap = $('#paperWrap');
  const ring = $('#cursorRing');

  // Tampon de trait (la ligne en cours de dessin)
  const strokeCanvas = document.createElement('canvas');
  strokeCanvas.width = DW;
  strokeCanvas.height = DH;
  const sctx = strokeCanvas.getContext('2d');

  // Tampon de calcul pour la gomme en direct
  const scratch = document.createElement('canvas');
  scratch.width = DW;
  scratch.height = DH;
  const xctx = scratch.getContext('2d');

  /* ============================================================
     État
     ============================================================ */
  const state = {
    tool: 'pen',
    toolByGroup: {},
    color: '#1f2937',
    color2: '#ffffff',
    size: 16,
    opacity: 1,
    smoothing: 0.3,
    pressure: true,
    palmReject: true,
    layers: [],
    activeId: null,
    drawing: false,
    eraseMode: false,
    selection: null,
  };

  let uid = 0;
  let stroke = null;
  let selectDrag = null;
  let selTransform = null; // déplacement / redimensionnement du contenu de la sélection
  let selDrag = null;
  let activePointerId = null;
  let lastPenTime = -1e9;
  let history = [];
  let hIndex = -1;
  let recent = [];
  let palettes = [];
  let activePaletteName = 'Par défaut';
  let hsv = { h: 0, s: 0, v: 0 };
  let wheelCtx = null;
  let wheelDpr = 1;
  let wheelGeom = null;
  let wheelZone = null;
  let wheelPointerId = null;
  let wheelBaseHue = -1;
  const wheelBaseCanvas = document.createElement('canvas');
  const viewState = { zoom: 1, panX: 0, panY: 0, fitScale: 1 };
  let spaceDown = false;
  let panId = null;
  let panStart = null;
  let lastPointer = null; // dernière position de la souris / du stylet (curseur main)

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

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d > 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max === 0 ? 0 : d / max, v: max };
  }

  function hsvToRgb(h, s, v) {
    const c = v * s;
    const hh = (((h % 360) + 360) % 360) / 60;
    const x = c * (1 - Math.abs((hh % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (hh < 1) { r = c; g = x; }
    else if (hh < 2) { r = x; g = c; }
    else if (hh < 3) { g = c; b = x; }
    else if (hh < 4) { g = x; b = c; }
    else if (hh < 5) { r = x; b = c; }
    else { r = c; b = x; }
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function clamp01(n) {
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  /* ============================================================
     Calques
     ============================================================ */
  function createLayer(name, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w || DW;
    canvas.height = h || DH;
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
      blend: 'normal',
      lockAlpha: false,
      clip: false,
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

  // Limite le dessin à la sélection en cours (rectangle).
  function clipToSelection(ctx) {
    const s = state.selection;
    if (!s) return;
    ctx.beginPath();
    ctx.rect(s.x, s.y, s.w, s.h);
    ctx.clip();
  }

  // Assemble les calques : modes de fusion, échelle de découpage, verrouillage
  // des pixels transparents et trait en cours.
  function compositeLayers(ctx) {
    for (let i = 0; i < state.layers.length; i++) {
      const layer = state.layers[i];
      if (!layer.visible) continue;
      const op = BLEND_OPS[layer.blend] || 'source-over';
      const live = state.drawing && stroke && stroke.cfg && stroke.cfg.kind !== 'select' && layer.id === stroke.layerId && layer.id === state.activeId;
      const base = i > 0 ? state.layers[i - 1] : null;
      const clipped = !!(layer.clip && base);

      if (!live && !clipped) {
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = op;
        ctx.drawImage(layer.canvas, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }

      xctx.setTransform(1, 0, 0, 1, 0, 0);
      xctx.globalAlpha = 1;
      xctx.globalCompositeOperation = 'source-over';
      xctx.clearRect(0, 0, DW, DH);
      xctx.drawImage(layer.canvas, 0, 0);

      if (live) {
        xctx.save();
        xctx.globalAlpha = state.opacity;
        if (state.eraseMode) {
          xctx.globalCompositeOperation = 'destination-out';
        } else {
          xctx.globalCompositeOperation = layer.lockAlpha ? 'source-atop' : 'source-over';
        }
        clipToSelection(xctx);
        xctx.drawImage(strokeCanvas, 0, 0);
        xctx.restore();
      }

      if (clipped) {
        xctx.globalAlpha = 1;
        xctx.globalCompositeOperation = 'destination-in';
        xctx.drawImage(base.canvas, 0, 0);
      }

      xctx.globalAlpha = 1;
      xctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = op;
      ctx.drawImage(scratch, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  const SEL_CURSORS = {
    nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
    n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
  };

  function selHandlePoints(r) {
    const mx = r.x + r.w / 2;
    const my = r.y + r.h / 2;
    return [
      ['nw', r.x, r.y], ['n', mx, r.y], ['ne', r.x + r.w, r.y],
      ['e', r.x + r.w, my], ['se', r.x + r.w, r.y + r.h], ['s', mx, r.y + r.h],
      ['sw', r.x, r.y + r.h], ['w', r.x, my],
    ];
  }

  // Taille d'un pixel écran exprimée dans les coordonnées de la toile.
  function selUiUnit() {
    const sc = (viewState.fitScale || 0.5) * (viewState.zoom || 1);
    return 1 / Math.max(0.04, sc);
  }

  function selHandleAt(x, y) {
    const t = selTransform;
    if (!t || t.mode !== 'resize') return null;
    const tol = 11 * selUiUnit();
    for (const [name, hx, hy] of selHandlePoints(t.rect)) {
      if (Math.abs(x - hx) <= tol && Math.abs(y - hy) <= tol) return name;
    }
    return null;
  }

  // Pixels sélectionnés en cours de déplacement ou de redimensionnement.
  function drawFloatingSelection(ctx) {
    const t = selTransform;
    if (!t) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(t.src, 0, 0, t.src.width, t.src.height, t.rect.x, t.rect.y, t.rect.w, t.rect.h);
    ctx.restore();
  }

  function drawSelectionOverlay(ctx) {
    const s = state.selection;
    if (!s || s.w < 1 || s.h < 1) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    const x = Math.round(s.x) + 0.5;
    const y = Math.round(s.y) + 0.5;
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(x, y, Math.round(s.w), Math.round(s.h));
    ctx.lineDashOffset = 5;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(x, y, Math.round(s.w), Math.round(s.h));
    if (selTransform && selTransform.mode === 'resize') {
      const u = selUiUnit();
      const hs = 8 * u;
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5 * u;
      for (const [, hx, hy] of selHandlePoints(selTransform.rect)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        ctx.strokeStyle = '#1f2937';
        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
      }
    }
    ctx.restore();
  }

  function render() {
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.globalAlpha = 1;
    vctx.globalCompositeOperation = 'source-over';
    vctx.fillStyle = '#ffffff';
    vctx.fillRect(0, 0, DW, DH);
    compositeLayers(vctx);
    drawFloatingSelection(vctx);
    drawSelectionOverlay(vctx);
  }

  /* ============================================================
     Moteur de pinceaux
     ============================================================ */
  function stamp(x, y, p, cfg, target) {
    const s = stroke;
    const size = s._size || state.size;
    const pr = cfg.sizePressure;
    const f = pr ? pr[0] + (pr[1] - pr[0]) * p : 1;
    let radius = Math.max(0.3, size * 0.5 * f);
    // Début de trait plus fin (effet de pose du pinceau).
    if (cfg.taper) {
      const t = Math.min(1, 0.2 + (s.len || 0) / (cfg.taper * 90 * Math.max(0.35, size / 24)));
      radius *= t;
    }
    // Dispersion : petites variations autour du tracé.
    if (cfg.jitter) {
      const j = cfg.jitter * radius * 2;
      x += (Math.random() - 0.5) * j;
      y += (Math.random() - 0.5) * j;
    }
    const rgb = s.rgb;

    const c = target || sctx;

    switch (cfg.kind) {
      case 'round': {
        c.globalAlpha = 1;
        if (cfg.soft > 0) {
          const inner = radius * (1 - cfg.soft);
          const g = c.createRadialGradient(x, y, Math.max(0, inner), x, y, radius);
          g.addColorStop(0, rgba(rgb, 1));
          g.addColorStop(1, rgba(rgb, 0));
          c.fillStyle = g;
        } else {
          c.fillStyle = s.color;
        }
        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);
        c.fill();
        break;
      }

      case 'grain': {
        const dots = Math.max(3, Math.round(radius * 1.6));
        const baseR = Math.max(0.45, radius * (cfg.dotBase || 0.075));
        c.fillStyle = s.color;
        for (let i = 0; i < dots; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * radius;
          const dr = baseR * (0.45 + Math.random() * 0.9);
          c.globalAlpha = cfg.flow * (0.55 + Math.random() * 0.6);
          c.beginPath();
          c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, dr, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
        break;
      }

      case 'bristle': {
        const hairs = Math.max(4, Math.min(30, Math.round(radius * 0.9)));
        const ang = ((cfg.angle !== undefined ? cfg.angle : 0) * Math.PI) / 180;
        const nx = Math.cos(ang + Math.PI / 2);
        const ny = Math.sin(ang + Math.PI / 2);
        const hairR = Math.max(0.4, radius * 0.1);
        c.fillStyle = s.color;
        for (let i = 0; i < hairs; i++) {
          const t = hairs > 1 ? (i / (hairs - 1)) * 2 - 1 : 0;
          const ox = nx * t * radius * 0.95;
          const oy = ny * t * radius * 0.95;
          c.globalAlpha = cfg.flow * (0.5 + Math.random() * 0.5);
          c.beginPath();
          c.arc(x + ox, y + oy, hairR * (0.7 + Math.random() * 0.6), 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
        break;
      }

      case 'nib': {
        const tilt = Math.max(-1, Math.min(1, (s.tilt || 0) / 60));
        c.save();
        c.translate(x, y);
        c.rotate((cfg.angle !== undefined ? cfg.angle * Math.PI / 180 : -Math.PI / 4) + tilt * 0.45);
        c.globalAlpha = cfg.flow;
        c.fillStyle = s.color;
        c.beginPath();
        c.ellipse(0, 0, radius * 1.12, Math.max(0.5, radius * 0.42), 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
        break;
      }

      case 'water': {
        c.globalAlpha = 1;
        const r = radius * 1.08;
        const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
        g.addColorStop(0, rgba(rgb, cfg.flow));
        g.addColorStop(0.62, rgba(rgb, cfg.flow * 0.55));
        g.addColorStop(1, rgba(rgb, 0));
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        // Deux petites touches pour un bord irrégulier, comme l'eau sur le papier.
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = radius * (0.35 + Math.random() * 0.55);
          const bx = x + Math.cos(a) * d;
          const by = y + Math.sin(a) * d;
          const br = Math.max(0.5, radius * (0.25 + Math.random() * 0.35));
          const bg = c.createRadialGradient(bx, by, 0, bx, by, br);
          bg.addColorStop(0, rgba(rgb, cfg.flow * 0.7));
          bg.addColorStop(1, rgba(rgb, 0));
          c.fillStyle = bg;
          c.beginPath();
          c.arc(bx, by, br, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      case 'spray': {
        const parts = 5;
        const spread = radius * (cfg.spread || 1.15);
        const rr = Math.max(1, radius * 0.45);
        for (let i = 0; i < parts; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * spread;
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d;
          const g = c.createRadialGradient(px, py, 0, px, py, rr);
          g.addColorStop(0, rgba(rgb, cfg.flow));
          g.addColorStop(1, rgba(rgb, 0));
          c.fillStyle = g;
          c.beginPath();
          c.arc(px, py, rr, 0, Math.PI * 2);
          c.fill();
        }
        break;
      }

      default:
        break;
    }
  }

  function pointFromEvent(e) {
    const r = view.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * DW;
    const y = ((e.clientY - r.top) / r.height) * DH;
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

    if (cfg.kind === 'smudge') {
      // Mélangeur : le calque est modifié pendant le geste. L'image de départ sert à annuler.
      stroke = {
        cfg,
        layerId: layer.id,
        px: pt.x,
        py: pt.y,
        before: layer.ctx.getImageData(0, 0, DW, DH),
      };
      updatePressure(pt.p);
      requestRender();
      return;
    }

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, DW, DH);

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
      len: 0,
    };

    if (cfg.kind === 'shape') drawShape(stroke, pt.x, pt.y);
    else if (cfg.kind === 'gradient') drawGradient(stroke, pt.x, pt.y);
    else stamp(pt.x, pt.y, pt.p, cfg);
    updatePressure(pt.p);
    requestRender();
  }

  // Formes (ligne, rectangle, ellipse) : dessinées dans le tampon de trait.
  function drawShape(s, x, y) {
    sctx.clearRect(0, 0, DW, DH);
    sctx.save();
    clipToSelection(sctx);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.strokeStyle = s.color;
    sctx.fillStyle = s.color;
    sctx.lineWidth = Math.max(1, state.size);
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    const x0 = s.sx;
    const y0 = s.sy;
    const rx = Math.min(x0, x);
    const ry = Math.min(y0, y);
    const rw = Math.abs(x - x0);
    const rh = Math.abs(y - y0);
    const shape = s.cfg.shape;
    if (shape === 'line') {
      sctx.beginPath();
      sctx.moveTo(x0, y0);
      sctx.lineTo(x, y);
      sctx.stroke();
    } else if (shape === 'rect') {
      sctx.strokeRect(rx, ry, rw, rh);
    } else if (shape === 'rectfill') {
      sctx.fillRect(rx, ry, rw, rh);
    } else if (shape === 'ellipse' || shape === 'ellipsefill') {
      sctx.beginPath();
      sctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      if (shape === 'ellipse') sctx.stroke();
      else sctx.fill();
    }
    sctx.restore();
  }

  // Dégradé linéaire ou radial, de la couleur principale vers la couleur secondaire.
  function drawGradient(s, x, y) {
    sctx.clearRect(0, 0, DW, DH);
    sctx.save();
    clipToSelection(sctx);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    const x0 = s.sx;
    const y0 = s.sy;
    let g;
    if (s.cfg.radial) {
      const d = Math.max(1, Math.hypot(x - x0, y - y0));
      g = sctx.createRadialGradient(x0, y0, 0, x0, y0, d);
    } else {
      g = sctx.createLinearGradient(x0, y0, x, y);
    }
    g.addColorStop(0, state.color);
    g.addColorStop(1, state.color2);
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, DW, DH);
    sctx.restore();
  }

  // Mélangeur : étire et mélange les couleurs du calque autour du stylet.
  function smudgeTo(s, x, y) {
    const layer = getLayer(s.layerId);
    if (!layer) return;
    const dx = x - s.px;
    const dy = y - s.py;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) return;
    const r = Math.max(1, state.size / 2);
    const strength = Math.min(1, Math.max(0.02, (s.cfg.strength || 0.5) * state.opacity));
    const steps = Math.max(1, Math.min(24, Math.ceil(dist / Math.max(1, r * 0.35))));
    const ox = dx / steps;
    const oy = dy / steps;
    const ctx = layer.ctx;
    for (let i = 1; i <= steps; i++) {
      const cx = s.px + ox * i;
      const cy = s.py + oy * i;
      ctx.save();
      clipToSelection(ctx);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = strength;
      ctx.drawImage(layer.canvas, ox, oy);
      ctx.restore();
    }
    s.px = x;
    s.py = y;
    requestRender();
  }

  function extendTo(tx, ty, p, smooth) {
    const s = stroke;
    if (!s) return;

    if (s.cfg.kind === 'shape') {
      s.px = tx;
      s.py = ty;
      s.pp = p;
      drawShape(s, tx, ty);
      return;
    }
    if (s.cfg.kind === 'gradient') {
      s.px = tx;
      s.py = ty;
      s.pp = p;
      drawGradient(s, tx, ty);
      return;
    }
    if (s.cfg.kind === 'smudge') {
      smudgeTo(s, tx, ty);
      return;
    }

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
        s.len += dist;
      } else {
        while (pos <= dist) {
          const f = pos / dist;
          s.len += pos;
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
      if (s.cfg.kind !== 'smudge') {
        ctx.save();
        clipToSelection(ctx);
        ctx.globalAlpha = state.opacity;
        if (s.cfg.erase) ctx.globalCompositeOperation = 'destination-out';
        else ctx.globalCompositeOperation = layer.lockAlpha ? 'source-atop' : 'source-over';
        ctx.drawImage(strokeCanvas, 0, 0);
        ctx.restore();
      }

      updateThumb(layer);
      const after = ctx.getImageData(0, 0, DW, DH);
      const entry = { type: 'pixel', layerId: layer.id, after };
      if (s.before) entry.before = s.before;
      pushHistory(entry);
    }

    sctx.clearRect(0, 0, DW, DH);
    stroke = null;
    state.drawing = false;
    state.eraseMode = false;
    updatePressure(0);

    if (BRUSH_KINDS.includes(s.cfg.kind) && !s.cfg.erase) addRecent(state.color);
    updateHistoryButtons();
    requestRender();
  }

  /* ============================================================
     Événements pointeur (souris, stylet, tactile)
     ============================================================ */
  function onPointerDown(e) {
    const now = performance.now();
    if (e.pointerType === 'pen') lastPenTime = now;

    // Déplacement de la toile : barre Espace + glisser, ou bouton du milieu
    if (isPanTrigger(e) && !state.drawing) {
      e.preventDefault();
      panId = e.pointerId;
      panStart = { x: e.clientX, y: e.clientY, panX: viewState.panX, panY: viewState.panY };
      try {
        view.setPointerCapture(e.pointerId);
      } catch (_) { /* ignore */ }
      document.body.classList.add('panning');
      showPanCursor();
      return;
    }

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
    if (cfg.kind === 'select') {
      e.preventDefault();
      if (selTransform) handleTransformDown(e);
      else beginSelectDrag(e);
      return;
    }
    if (cfg.kind === 'fill') {
      e.preventDefault();
      applyFill(e);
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

    if (panStart && e.pointerId === panId) {
      e.preventDefault();
      const z = appZoom();
      viewState.panX = panStart.panX + (e.clientX - panStart.x) / z;
      viewState.panY = panStart.panY + (e.clientY - panStart.y) / z;
      clampPan();
      applyView();
      return;
    }

    updateCursor(e);
    if (selTransform && !state.drawing) updateSelCursor(e);

    if (e.pointerType === 'pen' && !state.drawing) {
      updatePressure(e.pressure > 0 ? Math.min(1, Math.max(0.02, e.pressure)) : 0);
    }

    if (selDrag && e.pointerId === activePointerId) {
      e.preventDefault();
      const pt = pointFromEvent(e);
      moveSelDrag(pt);
      return;
    }
    if (selectDrag && e.pointerId === activePointerId) {
      e.preventDefault();
      const pt = pointFromEvent(e);
      updateSelectDrag(pt);
      return;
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

    let lastP = 0;
    for (const ev of evs) {
      if (ev.tiltX !== undefined) stroke.tilt = ev.tiltX;
      const pt = pointFromEvent(ev);
      lastP = pt.p;
      extendTo(pt.x, pt.y, pt.p, true);
    }
    // Jauge de pression : suit la pression réelle pendant le tracé.
    if (lastP > 0) updatePressure(lastP);

    requestRender();
  }

  function onPointerUp(e) {
    if (e.pointerId === panId) {
      panId = null;
      panStart = null;
      document.body.classList.remove('panning');
      if (!spaceDown) hidePanCursor();
      try {
        view.releasePointerCapture(e.pointerId);
      } catch (_) { /* ignore */ }
      return;
    }
    if (selDrag && e.pointerId === activePointerId) {
      try {
        view.releasePointerCapture(e.pointerId);
      } catch (_) { /* ignore */ }
      selDrag = null;
      state.drawing = false;
      activePointerId = null;
      updateHistoryButtons();
      requestRender();
      return;
    }
    if (selectDrag && e.pointerId === activePointerId) {
      try {
        view.releasePointerCapture(e.pointerId);
      } catch (_) { /* ignore */ }
      endSelectDrag();
      return;
    }
    if (!state.drawing || e.pointerId !== activePointerId || !stroke) return;
    const pt = pointFromEvent(e);
    // Termine la ligne exactement sous le stylet (le lissage crée un léger retard)
    extendTo(pt.x, pt.y, stroke.sp, false);
    endStroke();
    activePointerId = null;
  }

  function pickColor(e) {
    const r = view.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * DW);
    const y = Math.floor(((e.clientY - r.top) / r.height) * DH);
    if (x < 0 || y < 0 || x >= DW || y >= DH) return;
    render();
    const d = vctx.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(d[0], d[1], d[2]);
    setColor(hex);
    addRecent(hex);
  }

  function updateCursor(e) {
    if (e.pointerType === 'touch') return;
    if (!BRUSH_KINDS.includes(TOOLS[state.tool].kind)) {
      ring.style.display = 'none';
      return;
    }
    const rect = wrap.getBoundingClientRect();
    ring.style.display = 'block';
    const z = appZoom();
    ring.style.left = (e.clientX - rect.left) / (viewState.zoom * z) + 'px';
    ring.style.top = (e.clientY - rect.top) / (viewState.zoom * z) + 'px';
  }

  // Facteur de zoom CSS de l'interface (html { zoom: 0.9 }).
  // Les coordonnées client sont en pixels écran, le DOM en pixels locaux.
  function appZoom() {
    const z = parseFloat(getComputedStyle(document.documentElement).zoom);
    return z > 0 ? z : 1;
  }

  // Curseur « main » pour le déplacement (barre Espace) : main SVG nette.
  // Le point chaud est le bout de l'index, en haut à gauche de l'icône.
  function showPanCursor() {
    const pc = $('#panCursor');
    if (!pc || !lastPointer) return;
    const z = appZoom();
    pc.style.transform = 'translate(' + Math.round(lastPointer.x / z - 9) + 'px,' + Math.round(lastPointer.y / z - 3) + 'px)';
    pc.classList.add('show');
  }

  function hidePanCursor() {
    const pc = $('#panCursor');
    if (pc) pc.classList.remove('show');
  }

  function trackPanCursor(e) {
    if (e.pointerType === 'touch') return;
    lastPointer = { x: e.clientX, y: e.clientY };
    if (spaceDown || panStart) showPanCursor();
  }

  function updateRingSize() {
    // Le curseur est dans la toile : sa taille suit le zoom.
    const scale = viewState.fitScale || 0.5;
    const d = Math.max(7, state.size * scale);
    ring.style.width = d + 'px';
    ring.style.height = d + 'px';
    ring.style.borderWidth = Math.max(0.05, 1.5 / viewState.zoom) + 'px';
  }

  function updatePressure(p) {
    const v = Math.max(0, Math.min(1, Number(p) || 0));
    const bar = $('#pressureBar');
    if (bar) bar.style.width = Math.round(v * 100) + '%';
    const val = $('#pressureVal');
    if (val) val.textContent = Math.round(v * 100) + ' %';
  }

  /* ============================================================
     Historique (annuler / rétablir)
     ============================================================ */
  function pushHistory(entry) {
    setModified(true);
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
    else layer.ctx.clearRect(0, 0, DW, DH);
    updateThumb(layer);
  }

  function undo() {
    if (state.drawing) return;
    if (selTransform) commitSelTransform();
    if (hIndex < 0) return;
    const entry = history[hIndex];
    hIndex--;
    setModified(true);

    if (entry.type === 'pixel') {
      const layer = getLayer(entry.layerId);
      if (layer) {
        let snap = null;
        if (entry.before) {
          snap = entry.before;
        } else {
          for (let j = hIndex; j >= 0; j--) {
            const x = history[j];
            if (x.type === 'pixel' && x.layerId === entry.layerId) {
              snap = x.after;
              break;
            }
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
    if (state.drawing) return;
    if (selTransform) commitSelTransform();
    if (hIndex >= history.length - 1) return;
    const entry = history[++hIndex];
    setModified(true);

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
    if (selTransform) commitSelTransform();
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
    if (selTransform) commitSelTransform();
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
    if (selTransform) commitSelTransform();
    const layer = activeLayer();
    if (!layer) return;
    const before = layer.ctx.getImageData(0, 0, DW, DH);
    const sel = state.selection;
    if (sel) layer.ctx.clearRect(sel.x, sel.y, sel.w, sel.h);
    else layer.ctx.clearRect(0, 0, DW, DH);
    updateThumb(layer);
    pushHistory({ type: 'pixel', layerId: layer.id, after: layer.ctx.getImageData(0, 0, DW, DH), before });
    render();
  }

  /* ============================================================
     Sélection, remplissage
     ============================================================ */
  function selectAll() {
    if (state.drawing) return;
    if (selTransform) commitSelTransform();
    state.selection = { x: 0, y: 0, w: DW, h: DH };
    updateSelBar();
    requestRender();
  }

  function clearSelection() {
    if (state.drawing) return;
    if (selTransform) commitSelTransform();
    if (!state.selection) return;
    state.selection = null;
    updateSelBar();
    requestRender();
  }

  // Barre flottante sous la sélection : déplacer, redimensionner, supprimer, désélectionner.
  function updateSelBar() {
    const bar = $('#selBar');
    if (!bar) return;
    const cfg = TOOLS[state.tool];
    const show = !!state.selection && !!cfg && cfg.kind === 'select' && !selectDrag;
    bar.hidden = !show;
    if (!show) return;
    const busy = !!selTransform;
    const acts = $('#selActions');
    const conf = $('#selConfirm');
    if (acts) acts.hidden = busy;
    if (conf) conf.hidden = !busy;
    const del = $('#selDelete');
    if (del) del.disabled = !activeLayer();
    positionSelBar();
  }

  function positionSelBar() {
    const bar = $('#selBar');
    if (!bar || bar.hidden) return;
    const s = state.selection;
    if (!s) return;
    const z = appZoom();
    const sr = stage.getBoundingClientRect();
    const r = wrap.getBoundingClientRect();
    const cx = r.left + ((s.x + s.w / 2) / DW) * r.width;
    const bottom = r.top + ((s.y + s.h) / DH) * r.height;
    const topY = r.top + (s.y / DH) * r.height;
    const bw = bar.offsetWidth || 300;
    const bh = bar.offsetHeight || 34;
    let left = (cx - sr.left) / z - bw / 2;
    let top = (bottom - sr.top) / z + 10;
    if (top + bh > stage.clientHeight - 4) top = (topY - sr.top) / z - bh - 10;
    left = Math.max(6, Math.min(stage.clientWidth - bw - 6, left));
    top = Math.max(6, Math.min(stage.clientHeight - bh - 6, top));
    bar.style.left = Math.round(left) + 'px';
    bar.style.top = Math.round(top) + 'px';
  }

  function enterSelTransform(mode) {
    if (state.drawing || !state.selection || selTransform) return;
    const layer = activeLayer();
    if (!layer) return;
    if (!layer.visible) {
      layer.visible = true;
      refreshLayers();
    }
    const s = state.selection;
    const x = Math.max(0, Math.min(DW - 1, Math.round(s.x)));
    const y = Math.max(0, Math.min(DH - 1, Math.round(s.y)));
    const w = Math.max(1, Math.min(DW - x, Math.round(s.w)));
    const h = Math.max(1, Math.min(DH - y, Math.round(s.h)));
    const orig = { x, y, w, h };
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    src.getContext('2d').drawImage(layer.canvas, x, y, w, h, 0, 0, w, h);
    const before = layer.ctx.getImageData(0, 0, DW, DH);
    layer.ctx.clearRect(x, y, w, h);
    updateThumb(layer);
    selTransform = { mode, layerId: layer.id, before, src, orig, rect: { ...orig } };
    selDrag = null;
    state.selection = { ...selTransform.rect };
    setModified(true);
    updateSelBar();
    render();
  }

  function commitSelTransform() {
    const t = selTransform;
    if (!t) return;
    selTransform = null;
    selDrag = null;
    const layer = getLayer(t.layerId);
    if (layer) {
      const ctx = layer.ctx;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(t.src, 0, 0, t.src.width, t.src.height, t.rect.x, t.rect.y, t.rect.w, t.rect.h);
      ctx.restore();
      updateThumb(layer);
    }
    state.selection = { ...t.rect };
    if (layer) pushHistory({ type: 'pixel', layerId: layer.id, after: layer.ctx.getImageData(0, 0, DW, DH), before: t.before });
    const cfg = TOOLS[state.tool];
    if (cfg && !BRUSH_KINDS.includes(cfg.kind)) view.style.cursor = 'crosshair';
    updateSelBar();
    render();
  }

  function cancelSelTransform() {
    const t = selTransform;
    if (!t) return;
    selTransform = null;
    selDrag = null;
    const layer = getLayer(t.layerId);
    if (layer) applySnapshot(layer, t.before);
    state.selection = { ...t.orig };
    const cfg = TOOLS[state.tool];
    if (cfg && !BRUSH_KINDS.includes(cfg.kind)) view.style.cursor = 'crosshair';
    updateSelBar();
    render();
  }

  function deleteSelectionContent() {
    if (state.drawing || selTransform) return;
    const layer = activeLayer();
    const s = state.selection;
    if (!layer || !s) return;
    const before = layer.ctx.getImageData(0, 0, DW, DH);
    layer.ctx.clearRect(s.x, s.y, s.w, s.h);
    updateThumb(layer);
    pushHistory({ type: 'pixel', layerId: layer.id, after: layer.ctx.getImageData(0, 0, DW, DH), before });
    render();
  }

  function handleTransformDown(e) {
    const t = selTransform;
    if (!t || state.drawing) return;
    const pt = pointFromEvent(e);
    const r = t.rect;
    const inside = pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    const handle = t.mode === 'resize' ? selHandleAt(pt.x, pt.y) : null;
    if (!handle && !inside) {
      commitSelTransform();
      return;
    }
    e.preventDefault();
    activePointerId = e.pointerId;
    try {
      view.setPointerCapture(e.pointerId);
    } catch (_) { /* ignore */ }
    state.drawing = true;
    state.eraseMode = false;
    selDrag = { kind: handle ? 'resize' : 'move', handle, x0: pt.x, y0: pt.y, start: { ...r } };
  }

  function moveSelDrag(pt) {
    const d = selDrag;
    const t = selTransform;
    if (!d || !t) return;
    const dx = pt.x - d.x0;
    const dy = pt.y - d.y0;
    const s = d.start;
    let x0 = s.x;
    let y0 = s.y;
    let x1 = s.x + s.w;
    let y1 = s.y + s.h;
    if (d.kind === 'move') {
      x0 = Math.max(0, Math.min(DW - s.w, s.x + dx));
      y0 = Math.max(0, Math.min(DH - s.h, s.y + dy));
      x1 = x0 + s.w;
      y1 = y0 + s.h;
    } else {
      const h = d.handle;
      const MIN = 8;
      if (h.includes('w')) x0 = Math.max(0, Math.min(x1 - MIN, s.x + dx));
      if (h.includes('e')) x1 = Math.min(DW, Math.max(x0 + MIN, s.x + s.w + dx));
      if (h.includes('n')) y0 = Math.max(0, Math.min(y1 - MIN, s.y + dy));
      if (h.includes('s')) y1 = Math.min(DH, Math.max(y0 + MIN, s.y + s.h + dy));
    }
    t.rect.x = Math.round(x0);
    t.rect.y = Math.round(y0);
    t.rect.w = Math.max(1, Math.round(x1 - x0));
    t.rect.h = Math.max(1, Math.round(y1 - y0));
    state.selection = { ...t.rect };
    positionSelBar();
    requestRender();
  }

  function updateSelCursor(e) {
    if (!selTransform || state.drawing) return;
    const cfg = TOOLS[state.tool];
    if (!cfg || cfg.kind !== 'select') return;
    const pt = pointFromEvent(e);
    const r = selTransform.rect;
    const handle = selTransform.mode === 'resize' ? selHandleAt(pt.x, pt.y) : null;
    let cur = 'crosshair';
    if (handle) cur = SEL_CURSORS[handle] || 'pointer';
    else if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) cur = 'move';
    view.style.cursor = cur;
  }

  function beginSelectDrag(e) {
    if (state.drawing) return;
    const pt = pointFromEvent(e);
    activePointerId = e.pointerId;
    try {
      view.setPointerCapture(e.pointerId);
    } catch (_) { /* ignore */ }
    state.drawing = true;
    state.eraseMode = false;
    selectDrag = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    state.selection = null;
    updateSelBar();
    requestRender();
  }

  function updateSelectDrag(pt) {
    if (!selectDrag) return;
    selectDrag.x1 = pt.x;
    selectDrag.y1 = pt.y;
    const x = Math.max(0, Math.min(selectDrag.x0, selectDrag.x1));
    const y = Math.max(0, Math.min(selectDrag.y0, selectDrag.y1));
    const w = Math.min(DW, Math.max(selectDrag.x0, selectDrag.x1)) - x;
    const h = Math.min(DH, Math.max(selectDrag.y0, selectDrag.y1)) - y;
    state.selection = w >= 2 && h >= 2 ? { x, y, w, h } : null;
    requestRender();
  }

  function endSelectDrag() {
    selectDrag = null;
    state.drawing = false;
    activePointerId = null;
    updateHistoryButtons();
    updateSelBar();
    requestRender();
  }

  // Pot de peinture : remplit la zone continue de même couleur (dans la sélection si elle existe).
  function applyFill(e) {
    if (state.drawing) return;
    const layer = activeLayer();
    if (!layer) return;
    const r = view.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * DW);
    const y = Math.floor(((e.clientY - r.top) / r.height) * DH);
    if (x < 0 || y < 0 || x >= DW || y >= DH) return;
    if (!layer.visible) {
      layer.visible = true;
      refreshLayers();
    }
    const sel = state.selection;
    const bx0 = sel ? Math.max(0, Math.floor(sel.x)) : 0;
    const by0 = sel ? Math.max(0, Math.floor(sel.y)) : 0;
    const bx1 = sel ? Math.min(DW, Math.ceil(sel.x + sel.w)) : DW;
    const by1 = sel ? Math.min(DH, Math.ceil(sel.y + sel.h)) : DH;
    if (x < bx0 || x >= bx1 || y < by0 || y >= by1) {
      toast('Cliquez dans la sélection pour remplir');
      return;
    }
    const ctx = layer.ctx;
    const before = ctx.getImageData(0, 0, DW, DH);
    const img = ctx.getImageData(0, 0, DW, DH);
    const data = img.data;
    const fill = hexToRgb(state.color);
    const start = (y * DW + x) * 4;
    const tr = data[start];
    const tg = data[start + 1];
    const tb = data[start + 2];
    const ta = data[start + 3];
    const tol = 32;
    // Le pixel cliqué a déjà la couleur de remplissage : rien à faire.
    if (ta >= 255 - tol && Math.abs(fill[0] - tr) <= tol && Math.abs(fill[1] - tg) <= tol && Math.abs(fill[2] - tb) <= tol) return;
    const near = (i) => ta === 0
      ? data[i + 3] <= tol
      : data[i + 3] >= ta - tol && Math.abs(data[i] - tr) <= tol && Math.abs(data[i + 1] - tg) <= tol && Math.abs(data[i + 2] - tb) <= tol;
    if (!near(start)) return;
    const stack = [[x, y]];
    while (stack.length) {
      const px = stack[stack.length - 1][0];
      const py = stack.pop()[1];
      if (!near((py * DW + px) * 4)) continue;
      let lx = px;
      let rx = px;
      while (lx > bx0 && near((py * DW + lx - 1) * 4)) lx--;
      while (rx < bx1 - 1 && near((py * DW + rx + 1) * 4)) rx++;
      for (let sx = lx; sx <= rx; sx++) {
        const k = (py * DW + sx) * 4;
        data[k] = fill[0];
        data[k + 1] = fill[1];
        data[k + 2] = fill[2];
        data[k + 3] = 255;
      }
      for (const ny of [py - 1, py + 1]) {
        if (ny < by0 || ny >= by1) continue;
        let inRun = false;
        for (let sx = lx; sx <= rx; sx++) {
          if (near((ny * DW + sx) * 4)) {
            if (!inRun) {
              stack.push([sx, ny]);
              inRun = true;
            }
          } else {
            inRun = false;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    updateThumb(layer);
    pushHistory({ type: 'pixel', layerId: layer.id, after: ctx.getImageData(0, 0, DW, DH), before });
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
    // Curseur vertical : la valeur monte du bas vers le haut.
    const deg = el.classList.contains('v-slider') ? 0 : 90;
    el.style.background = `linear-gradient(${deg}deg, #3b93ff 0%, #1677e8 ${p}%, #343434 ${p}%)`;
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
        setModified(true);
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

      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = 'ltag' + (layer.lockAlpha ? ' on' : '');
      lockBtn.textContent = 'α';
      lockBtn.title = 'Verrouiller les pixels transparents';
      lockBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        layer.lockAlpha = !layer.lockAlpha;
        setModified(true);
        refreshLayers();
        render();
      });

      const clipBtn = document.createElement('button');
      clipBtn.type = 'button';
      clipBtn.className = 'ltag' + (layer.clip ? ' on' : '');
      clipBtn.textContent = '↓';
      clipBtn.title = 'Échelle de découpage : découpe ce calque sur celui du dessous';
      clipBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        layer.clip = !layer.clip;
        setModified(true);
        refreshLayers();
        render();
      });

      row.append(eye, thumb, name, lockBtn, clipBtn);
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
    const blendSel = $('#blendSelect');
    if (blendSel) blendSel.value = active && BLEND_OPS[active.blend] ? active.blend : 'normal';
  }

  /* ============================================================
     Interface : couleur
     ============================================================ */
  function setColor(hex) {
    const n = normalizeHex(hex);
    if (!n) return false;
    state.color = n;
    syncHsvFromColor();
    syncColorUI();
    saveSettings();
    return true;
  }

  function syncHsvFromColor() {
    const [r, g, b] = hexToRgb(state.color);
    const n = rgbToHsv(r, g, b);
    if (n.s > 0.0001) hsv.h = n.h;
    hsv.s = n.s;
    hsv.v = n.v;
  }

  function applyHsv() {
    hsv.h = ((hsv.h % 360) + 360) % 360;
    hsv.s = clamp01(hsv.s);
    hsv.v = clamp01(hsv.v);
    const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
    state.color = rgbToHex(r, g, b);
    syncColorUI();
    saveSettings();
  }

  function swapColors() {
    const t = state.color;
    state.color = state.color2;
    state.color2 = t;
    syncHsvFromColor();
    syncColorUI();
    saveSettings();
  }

  function syncColorUI() {
    const c = state.color;
    const primary = $('#primaryColor');
    if (primary) primary.style.background = c;
    const second = $('#secondaryColor');
    if (second) second.style.background = state.color2;
    const hex = $('#hexInput');
    if (document.activeElement !== hex) hex.value = c.toUpperCase();
    const hr = $('#hueRange'), sr = $('#satRange'), vr = $('#valRange');
    if (hr) {
      hr.value = Math.min(359, Math.round(hsv.h));
      sr.value = Math.round(hsv.s * 100);
      vr.value = Math.round(hsv.v * 100);
      $('#hueVal').textContent = String(Math.round(hsv.h));
      $('#satVal').textContent = String(Math.round(hsv.s * 100));
      $('#valVal').textContent = String(Math.round(hsv.v * 100));
      setSliderFill(hr);
      setSliderFill(sr);
      setSliderFill(vr);
    }
    drawWheel();
    document.querySelectorAll('#swatches .swatch, #recent .swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.color === c);
    });
    const rem = $('#paletteRemove');
    if (rem) {
      const p = currentPalette();
      rem.disabled = !p || !p.colors.includes(c);
    }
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

  /* --- Ensembles de couleurs --- */
  function currentPalette() {
    return palettes.find((p) => p.name === activePaletteName) || palettes[0] || null;
  }

  function renderPaletteSelect() {
    const sel = $('#paletteSelect');
    if (!sel) return;
    sel.innerHTML = '';
    for (const p of palettes) {
      const o = document.createElement('option');
      o.value = p.name;
      o.textContent = p.name;
      sel.appendChild(o);
    }
    const cur = currentPalette();
    if (cur) sel.value = cur.name;
  }

  function renderSwatches() {
    const sw = $('#swatches');
    if (!sw) return;
    sw.innerHTML = '';
    const p = currentPalette();
    if (!p) return;
    for (const c of p.colors) sw.appendChild(makeSwatch(c));
  }

  function addPaletteColor() {
    const p = currentPalette();
    if (!p || p.colors.includes(state.color)) return;
    p.colors.push(state.color);
    saveSettings();
    renderSwatches();
    syncColorUI();
  }

  function removePaletteColor() {
    const p = currentPalette();
    if (!p) return;
    const next = p.colors.filter((c) => c !== state.color);
    if (next.length === p.colors.length) return;
    p.colors = next;
    saveSettings();
    renderSwatches();
    syncColorUI();
  }

  /* --- Disque chromatique --- */
  function setupWheel() {
    const canvas = $('#colorWheel');
    if (!canvas) return;
    wheelDpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(WHEEL_SIZE * wheelDpr);
    canvas.height = Math.round(WHEEL_SIZE * wheelDpr);
    wheelCtx = canvas.getContext('2d');
    wheelCtx.setTransform(wheelDpr, 0, 0, wheelDpr, 0, 0);
    const c = WHEEL_SIZE / 2;
    const outer = c - 2;
    const inner = outer - 16;
    const side = Math.floor(inner * 1.34);
    wheelGeom = { c, outer, inner, side, x0: c - side / 2, y0: c - side / 2 };

    canvas.addEventListener('pointerdown', (e) => {
      const zone = wheelZoneAt(e);
      if (!zone) return;
      wheelZone = zone;
      wheelPointerId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      e.preventDefault();
      wheelSetFromEvent(e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (wheelPointerId !== e.pointerId) return;
      wheelSetFromEvent(e);
    });
    const end = (e) => {
      if (wheelPointerId !== e.pointerId) return;
      wheelPointerId = null;
      wheelZone = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function wheelPoint(e) {
    const r = $('#colorWheel').getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (WHEEL_SIZE / (r.width || WHEEL_SIZE)),
      y: (e.clientY - r.top) * (WHEEL_SIZE / (r.height || WHEEL_SIZE)),
    };
  }

  function wheelZoneAt(e) {
    const g = wheelGeom;
    if (!g) return null;
    const p = wheelPoint(e);
    const dx = p.x - g.c, dy = p.y - g.c;
    const d = Math.hypot(dx, dy);
    if (p.x >= g.x0 && p.x <= g.x0 + g.side && p.y >= g.y0 && p.y <= g.y0 + g.side) return 'sv';
    if (d >= g.inner - 1 && d <= g.outer + 4) return 'ring';
    return null;
  }

  function wheelSetFromEvent(e) {
    const g = wheelGeom;
    if (!g || !wheelZone) return;
    const p = wheelPoint(e);
    if (wheelZone === 'ring') {
      const dx = p.x - g.c, dy = p.y - g.c;
      hsv.h = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
    } else {
      hsv.s = clamp01((p.x - g.x0) / g.side);
      hsv.v = clamp01(1 - (p.y - g.y0) / g.side);
    }
    applyHsv();
  }

  function renderWheelBase() {
    const g = wheelGeom;
    if (!g) return;
    wheelBaseCanvas.width = Math.round(WHEEL_SIZE * wheelDpr);
    wheelBaseCanvas.height = Math.round(WHEEL_SIZE * wheelDpr);
    const bctx = wheelBaseCanvas.getContext('2d');
    bctx.setTransform(wheelDpr, 0, 0, wheelDpr, 0, 0);
    const { c, outer, inner, side, x0, y0 } = g;
    bctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
    // Anneau de teinte : 0° en haut, sens horaire.
    const midR = (outer + inner) / 2;
    bctx.lineWidth = outer - inner;
    for (let a = 0; a < 360; a++) {
      const [r, gg, b] = hsvToRgb(a, 1, 1);
      bctx.beginPath();
      bctx.strokeStyle = rgbToHex(r, gg, b);
      bctx.arc(c, c, midR, (a - 0.7 - 90) * Math.PI / 180, (a + 0.7 - 90) * Math.PI / 180);
      bctx.stroke();
    }
    // Carré saturation / valeur pour la teinte active.
    const [hr, hg, hb] = hsvToRgb(hsv.h, 1, 1);
    bctx.fillStyle = rgbToHex(hr, hg, hb);
    bctx.fillRect(x0, y0, side, side);
    let gr = bctx.createLinearGradient(x0, 0, x0 + side, 0);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    bctx.fillStyle = gr;
    bctx.fillRect(x0, y0, side, side);
    gr = bctx.createLinearGradient(0, y0, 0, y0 + side);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    bctx.fillStyle = gr;
    bctx.fillRect(x0, y0, side, side);
    bctx.strokeStyle = 'rgba(0,0,0,0.55)';
    bctx.lineWidth = 1;
    bctx.strokeRect(x0 + 0.5, y0 + 0.5, side - 1, side - 1);
    wheelBaseHue = hsv.h;
  }

  function drawWheel() {
    const ctx = wheelCtx;
    const g = wheelGeom;
    if (!ctx || !g) return;
    if (wheelBaseHue !== hsv.h) renderWheelBase();
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
    ctx.drawImage(wheelBaseCanvas, 0, 0, WHEEL_SIZE, WHEEL_SIZE);
    // Repère du carré S/V.
    const mx = g.x0 + hsv.s * g.side;
    const my = g.y0 + (1 - hsv.v) * g.side;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Repère de teinte sur l'anneau.
    const midR = (g.outer + g.inner) / 2;
    const rad = hsv.h * Math.PI / 180;
    ctx.save();
    ctx.translate(g.c + midR * Math.sin(rad), g.c - midR * Math.cos(rad));
    ctx.rotate(rad);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(-8, -4, 16, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
    if (selTransform) commitSelTransform();
    state.tool = tool;
    const cfg = TOOLS[tool];
    const group = cfg.group;
    state.toolByGroup[group] = tool;
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === group);
    });
    renderSubPanel(group);
    const brushKind = BRUSH_KINDS.includes(cfg.kind);
    view.style.cursor = brushKind ? 'none' : 'crosshair';
    if (!brushKind) ring.style.display = 'none';
    saveSettings();
    updateSelBar();
  }

  // Clique sur une famille d'outils : reprend le dernier pinceau utilisé.
  function selectGroup(group) {
    if (!GROUPS[group]) return;
    const list = groupTools(group);
    if (!list.length) return;
    const last = state.toolByGroup[group];
    selectTool(list.includes(last) ? last : list[0]);
  }

  function drawBrushPreview(canvas, cfg) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (cfg.kind === 'picker') return;
    if (!BRUSH_KINDS.includes(cfg.kind)) {
      // Aperçu simple pour les outils qui ne sont pas des pinceaux.
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.fillStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const yc = h / 2;
      if (cfg.kind === 'fill') {
        ctx.beginPath();
        ctx.moveTo(w * 0.3, yc + 6);
        ctx.quadraticCurveTo(w * 0.3, yc - 6, w * 0.42, yc - 6);
        ctx.lineTo(w * 0.6, yc + 6);
        ctx.lineTo(w * 0.46, yc + 9);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w * 0.72, yc + 4, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.kind === 'gradient') {
        const g = ctx.createLinearGradient(w * 0.18, 0, w * 0.82, 0);
        g.addColorStop(0, '#e2e8f0');
        g.addColorStop(1, 'rgba(226,232,240,0.05)');
        ctx.fillStyle = g;
        ctx.fillRect(w * 0.18, yc - 6, w * 0.64, 12);
        ctx.strokeRect(w * 0.18, yc - 6, w * 0.64, 12);
      } else if (cfg.kind === 'shape') {
        ctx.strokeRect(w * 0.2, yc - 7, w * 0.24, 14);
        ctx.beginPath();
        ctx.ellipse(w * 0.68, yc, w * 0.16, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (cfg.kind === 'smudge') {
        ctx.globalAlpha = 0.75;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(w * 0.24 + i * w * 0.13, yc + Math.sin(i) * 2, 5 - i * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (cfg.kind === 'select') {
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(w * 0.2, yc - 8, w * 0.6, 16);
      }
      ctx.restore();
      return;
    }
    const prevStroke = stroke;
    const prevSize = state.size;
    const big = cfg.kind === 'water' || cfg.kind === 'spray' || cfg.kind === 'bristle';
    stroke = { rgb: [226, 232, 240], color: '#e2e8f0', tilt: 0, len: 0, _size: big ? 13 : 9 };
    state.size = stroke._size;
    try {
      const n = 46;
      const x0 = 9;
      const x1 = w - 9;
      const yc = h / 2;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const p = 0.12 + 0.88 * Math.sin(Math.PI * t);
        const x = x0 + (x1 - x0) * t;
        const y = yc + Math.sin(t * Math.PI * 1.4) * (h * 0.12);
        stroke.len = t * ((x1 - x0) * 2.2);
        stamp(x, y, p, cfg, ctx);
      }
    } finally {
      ctx.globalAlpha = 1;
      stroke = prevStroke;
      state.size = prevSize;
    }
  }

  function renderRail() {
    const rail = $('#rail');
    if (!rail) return;
    rail.innerHTML = '';
    const addSep = () => {
      const sep = document.createElement('div');
      sep.className = 'tool-sep';
      rail.appendChild(sep);
    };
    for (const [id, g] of Object.entries(GROUPS)) {
      if (id === 'picker' && rail.children.length) addSep();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool' + (TOOLS[state.tool].group === id ? ' active' : '');
      btn.dataset.tool = id;
      btn.title = g.label + (g.key ? ` (${g.key.toUpperCase()})` : '');
      btn.innerHTML = `<svg class="icon"><use href="#${g.icon || 'i-pen'}"/></svg>` + (g.key ? `<kbd>${g.key.toUpperCase()}</kbd>` : '');
      btn.addEventListener('click', () => selectGroup(id));
      rail.appendChild(btn);
    }
  }

  function renderSubPanel(group) {
    const title = $('#subTitle');
    const listBox = $('#subList');
    if (!title || !listBox) return;
    const g = GROUPS[group] ? group : TOOLS[state.tool].group;
    title.textContent = GROUPS[g].label;
    listBox.innerHTML = '';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const id of groupTools(g)) {
      const cfg = TOOLS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sub-tool' + (id === state.tool ? ' active' : '');
      btn.dataset.brush = id;
      btn.title = cfg.label;
      const cv = document.createElement('canvas');
      cv.width = Math.round(136 * dpr);
      cv.height = Math.round(26 * dpr);
      btn.appendChild(cv);
      const name = document.createElement('span');
      name.textContent = cfg.label;
      btn.appendChild(name);
      btn.addEventListener('click', () => selectTool(id));
      listBox.appendChild(btn);
      drawBrushPreview(cv, cfg);
    }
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

  let sizeHudTimer = null;

  function showSizeHud() {
    const el = $('#sizeHud');
    if (!el) return;
    el.textContent = 'Taille : ' + state.size + ' px';
    el.hidden = false;
    el.classList.add('show');
    if (sizeHudTimer) clearTimeout(sizeHudTimer);
    sizeHudTimer = setTimeout(() => {
      el.classList.remove('show');
      sizeHudTimer = setTimeout(() => { el.hidden = true; }, 220);
    }, 900);
  }

  /* ============================================================
     Export PNG
     ============================================================ */
  function exportPNG() {
    if (selTransform) commitSelTransform();
    const out = document.createElement('canvas');
    out.width = DW;
    out.height = DH;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, DW, DH);
    compositeLayers(ctx);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'strok.png';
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
     Import : images et PDF (menu Fichier > Importer, glisser-déposer)
     ============================================================ */
  const IMPORT_MAX_BYTES = 80 * 1024 * 1024;
  const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif', 'ico'];
  let pdfLibPromise = null;

  function fileExt(name) {
    const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  // pdf.js est chargé seulement quand on importe un PDF.
  function loadPdfLib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfLibPromise) return pdfLibPromise;
    // pdf.js est fourni avec l'application : l'import PDF marche aussi hors ligne.
    const base = 'vendor/pdfjs/';
    pdfLibPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = base + 'pdf.min.js';
      s.onload = () => {
        if (!window.pdfjsLib) {
          reject(new Error('bibliothèque PDF indisponible'));
          return;
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      s.onerror = () => reject(new Error('bibliothèque PDF introuvable'));
      document.head.appendChild(s);
    });
    pdfLibPromise.catch(() => { pdfLibPromise = null; });
    return pdfLibPromise;
  }

  function decodeWithImg(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          URL.revokeObjectURL(url);
          reject(new Error('image sans taille lisible'));
          return;
        }
        resolve({
          w,
          h,
          draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(img, dx, dy, dw, dh),
        });
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('image illisible'));
      };
      img.src = url;
    });
  }

  // Transforme un fichier en source dessinable : { w, h, pages?, draw(ctx, dx, dy, dw, dh) }.
  async function decodeImportFile(name, buffer) {
    const ext = fileExt(name);
    if (ext === 'pdf') {
      const lib = await loadPdfLib();
      const pdf = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
      const page = await pdf.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const longSide = Math.max(base.width, base.height);
      // Rendu assez grand pour rester net, sans dépasser 4096 px de côté.
      const scale = Math.min(Math.max(1.5, 1600 / longSide), 4096 / longSide);
      const viewport = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(viewport.width));
      c.height = Math.max(1, Math.round(viewport.height));
      const cx = c.getContext('2d');
      cx.fillStyle = '#ffffff';
      cx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: cx, viewport }).promise;
      return {
        w: c.width,
        h: c.height,
        pages: pdf.numPages,
        draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(c, dx, dy, dw, dh),
      };
    }
    if (IMAGE_EXT.includes(ext) || !ext) {
      const blob = new Blob([buffer]);
      try {
        const bmp = await createImageBitmap(blob);
        return {
          w: bmp.width,
          h: bmp.height,
          draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(bmp, dx, dy, dw, dh),
        };
      } catch (_) {
        return await decodeWithImg(blob);
      }
    }
    throw new Error('format non pris en charge (images et PDF seulement)');
  }

  function importLayerName(name) {
    const base = String(name || 'Image').replace(/\.[a-z0-9]+$/i, '').trim();
    return (base || 'Image').slice(0, 40);
  }

  async function importOne(name, buffer) {
    const src = await decodeImportFile(name, buffer);
    if (!(src.w > 0 && src.h > 0)) throw new Error('contenu illisible');

    // Aucune toile ouverte (accueil) : on crée une toile à la taille de l'image.
    let created = false;
    if (!cur()) {
      const cw = Math.max(64, Math.min(8192, Math.round(src.w)));
      const ch = Math.max(64, Math.min(8192, Math.round(src.h)));
      newDocument(importLayerName(name), cw, ch);
      created = true;
    }
    if (!cur()) throw new Error('aucune toile');
    if (!created && state.layers.length >= MAX_LAYERS) {
      throw new Error('nombre maximum de calques atteint (' + MAX_LAYERS + ')');
    }

    const fit = Math.min(DW / src.w, DH / src.h, 1);
    const dw = Math.max(1, Math.round(src.w * fit));
    const dh = Math.max(1, Math.round(src.h * fit));
    const dx = Math.round((DW - dw) / 2);
    const dy = Math.round((DH - dh) / 2);

    const layer = createLayer(importLayerName(name), DW, DH);
    layer.ctx.imageSmoothingEnabled = true;
    layer.ctx.imageSmoothingQuality = 'high';
    src.draw(layer.ctx, dx, dy, dw, dh);
    updateThumb(layer);

    if (created) {
      // Nouvelle toile : le calque vide de départ est remplacé par l'image.
      state.layers = [layer];
      state.activeId = layer.id;
      history = [];
      hIndex = -1;
    } else {
      const idx = state.layers.findIndex((l) => l.id === state.activeId);
      state.layers.splice(idx + 1, 0, layer);
      state.activeId = layer.id;
      pushHistory({ type: 'layer-add', layer, index: idx + 1 });
    }
    refreshLayers();
    render();
    setModified(true);
    fitPaper();
    updateHistoryButtons();
    return { name: importLayerName(name), pages: src.pages || 0 };
  }

  async function importFiles(files) {
    if (state.drawing || !files || !files.length) return 0;
    let ok = 0;
    for (const f of files) {
      try {
        const buf = f.buffer instanceof ArrayBuffer ? f.buffer : f.buffer.buffer;
        if (!buf || buf.byteLength > IMPORT_MAX_BYTES) throw new Error('fichier trop volumineux (80 Mo maximum)');
        const info = await importOne(f.name, buf);
        ok++;
        toast(
          info.pages > 0
            ? 'PDF importé' + (info.pages > 1 ? ' (page 1 sur ' + info.pages + ')' : '') + ' : ' + info.name
            : 'Image importée : ' + info.name
        );
      } catch (err) {
        toast('Import impossible : ' + (f.name || 'fichier') + ' — ' + (err && err.message ? err.message : err));
      }
    }
    return ok;
  }

  function importFromDialog() {
    if (state.drawing) return;
    const invoke = tauriInvoke();
    if (invoke) {
      invoke('pick_import_files')
        .then((res) => {
          if (!res || !res.length) return;
          return importFiles(res.map((f) => ({ name: f.name, buffer: base64ToBytes(f.data) })));
        })
        .catch((err) => toast('Import impossible : ' + err));
    } else {
      const input = $('#importInput');
      input.value = '';
      input.click();
    }
  }

  function setupFileDrop() {
    const overlay = $('#dropOverlay');
    const show = () => { if (overlay) overlay.classList.add('show'); };
    const hide = () => { if (overlay) overlay.classList.remove('show'); };

    if (tauriInvoke()) {
      // Application Windows : Tauri reçoit les fichiers déposés avec leur chemin.
      const t = window.__TAURI__;
      if (t && t.event && t.event.listen) {
        t.event.listen('tauri://drag-enter', show);
        t.event.listen('tauri://drag-over', show);
        t.event.listen('tauri://drag-leave', hide);
        t.event.listen('tauri://drag-drop', (ev) => {
          hide();
          const paths = ev && ev.payload && Array.isArray(ev.payload.paths) ? ev.payload.paths : [];
          if (!paths.length) return;
          tauriInvoke()('read_import_files', { paths })
            .then((res) => importFiles((res || []).map((f) => ({ name: f.name, buffer: base64ToBytes(f.data) }))))
            .catch((err) => toast('Import impossible : ' + err));
        });
      }
      return;
    }

    // Navigateur : glisser-déposer classique.
    let depth = 0;
    const hasFiles = (e) => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      show();
    });
    window.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', (e) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) hide();
    });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      hide();
      const list = Array.from(e.dataTransfer.files || []);
      if (!list.length) return;
      (async () => {
        const files = [];
        for (const f of list) {
          try {
            files.push({ name: f.name, buffer: await f.arrayBuffer() });
          } catch (_) {
            toast('Import impossible : ' + f.name + ' — lecture impossible');
          }
        }
        await importFiles(files);
      })();
    });
  }

  /* ============================================================
     Mise en page
     ============================================================ */
  function fitPaper() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const pad = window.innerWidth < 640 ? 16 : 40;
    const sw = Math.max(120, stage.clientWidth - pad);
    const sh = Math.max(80, stage.clientHeight - pad);
    const scale = Math.min(sw / DW, sh / DH);
    viewState.fitScale = scale;
    wrap.style.width = Math.floor(DW * scale) + 'px';
    wrap.style.height = Math.floor(DH * scale) + 'px';
    clampPan();
    applyView();
    updateRingSize();
  }

  /* ============================================================
     Zoom / déplacement de la toile
     ============================================================ */
  // Taille de la toile active : redimensionne les tampons de travail.
  function setDocSize(w, h) {
    DW = w;
    DH = h;
    if (view.width !== w || view.height !== h) {
      view.width = w;
      view.height = h;
    }
    if (strokeCanvas.width !== w || strokeCanvas.height !== h) {
      strokeCanvas.width = w;
      strokeCanvas.height = h;
    }
    if (scratch.width !== w || scratch.height !== h) {
      scratch.width = w;
      scratch.height = h;
    }
  }

  function clampPan() {
    const v = viewState;
    const w = wrap.offsetWidth * v.zoom;
    const h = wrap.offsetHeight * v.zoom;
    const keep = 70;
    const maxX = (stage.clientWidth + w) / 2 - keep;
    const maxY = (stage.clientHeight + h) / 2 - keep;
    v.panX = Math.min(maxX, Math.max(-maxX, v.panX));
    v.panY = Math.min(maxY, Math.max(-maxY, v.panY));
  }

  function applyView() {
    const v = viewState;
    wrap.style.transform = `translate(${v.panX}px, ${v.panY}px) scale(${v.zoom})`;
    const zb = $('#zoomBtn');
    if (zb) zb.textContent = Math.round(v.zoom * 100) + ' %';
    positionSelBar();
  }

  function zoomAt(clientX, clientY, factor) {
    const v = viewState;
    const z = appZoom();
    const r = stage.getBoundingClientRect();
    const cx = (r.left + r.width / 2) / z;
    const cy = (r.top + r.height / 2) / z;
    const px = clientX / z;
    const py = clientY / z;
    const next = Math.min(8, Math.max(0.25, v.zoom * factor));
    if (Math.abs(next - v.zoom) < 0.0001) return;
    const ux = (px - cx - v.panX) / v.zoom;
    const uy = (py - cy - v.panY) / v.zoom;
    v.zoom = next;
    v.panX = px - cx - next * ux;
    v.panY = py - cy - next * uy;
    clampPan();
    applyView();
    updateRingSize();
  }

  function zoomCenter(factor) {
    const r = stage.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
  }

  function resetView() {
    viewState.zoom = 1;
    viewState.panX = 0;
    viewState.panY = 0;
    clampPan();
    applyView();
    updateRingSize();
  }

  function isPanTrigger(e) {
    return spaceDown || (e.pointerType === 'mouse' && e.button === 1);
  }

  /* ============================================================
     Toile .strok : format, enregistrer, ouvrir, récents, accueil
     ============================================================ */
  const PROJECT_MAGIC = [0x53, 0x54, 0x52, 0x4f]; // "STRO"
  const LEGACY_MAGIC = [0x58, 0x50, 0x45, 0x4e]; // "XPEN" (anciennes toiles)
  const PROJECT_VERSION = 2;
  const RECENT_FILES_KEY = 'xpen-studio-recents-v1';
  let project = null; // raccourci vers le projet de l'onglet actif : { path, name, modified }
  let docs = []; // toiles ouvertes (onglets)
  let activeDocId = null;
  let docUid = 0;
  let homeQueue = null;
  let openMenu = null;
  let recentFiles = [];
  let pendingAction = null;
  let pendingUpdate = null;
  let modalMode = 'leave';
  let toastTimer = null;

  function tauriInvoke() {
    const t = window.__TAURI__;
    return t && t.core && t.core.invoke ? t.core.invoke : null;
  }

  /* Stockage des toiles dans le navigateur (IndexedDB) : dans la version
     web, les toiles récentes se rouvrent sans fichier sur le disque. */
  const WEB_DB = 'strok-web-v1';
  const WEB_STORE = 'toiles';

  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('stockage indisponible')); return; }
      const req = indexedDB.open(WEB_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WEB_STORE)) db.createObjectStore(WEB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('stockage indisponible'));
    });
  }

  async function idbTx(mode, fn) {
    const db = await idbOpen();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(WEB_STORE, mode);
        const req = fn(tx.objectStore(WEB_STORE));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error || new Error('stockage impossible'));
        tx.onabort = () => reject(tx.error || new Error('stockage impossible'));
      });
    } finally {
      db.close();
    }
  }

  function idbPut(key, buffer) {
    return idbTx('readwrite', (s) => s.put(buffer, key));
  }

  function idbGet(key) {
    return idbTx('readonly', (s) => s.get(key));
  }

  function baseName(path) {
    return String(path).split(/[\\/]/).pop() || String(path);
  }

  function updateTitle() {
    const homeOpen = !$('#home').hidden;
    if (homeOpen || !project) {
      document.title = 'Strok';
      return;
    }
    const name = project.name || 'Sans titre';
    document.title = 'Strok — ' + name + (project.modified ? ' •' : '');
  }

  function setModified(m) {
    if (!project || project.modified === m) return;
    project.modified = m;
    updateTitle();
    renderTabs();
  }

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('show'));
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      toastTimer = setTimeout(() => { el.hidden = true; }, 250);
    }, 2600);
  }

  function bytesToBase64(bytes) {
    let s = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(s);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function canvasToPngBytes(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('image du calque illisible'));
          return;
        }
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
      }, 'image/png');
    });
  }

  async function serializeProject() {
    const enc = new TextEncoder();
    const head = new Uint8Array(24);
    const hv = new DataView(head.buffer);
    head.set(PROJECT_MAGIC, 0);
    hv.setUint32(4, PROJECT_VERSION, true);
    hv.setUint32(8, DW, true);
    hv.setUint32(12, DH, true);
    const activeIdx = Math.max(0, state.layers.findIndex((l) => l.id === state.activeId));
    hv.setUint32(16, activeIdx, true);
    hv.setUint32(20, state.layers.length, true);
    const chunks = [head];

    for (const layer of state.layers) {
      const name = enc.encode(layer.name || 'Calque');
      const lenArr = new Uint16Array([Math.min(65535, name.length)]);
      chunks.push(new Uint8Array(lenArr.buffer));
      chunks.push(name.subarray(0, lenArr[0]));

      // visibilité (1 octet) + opacité (f32) + options (1 octet) + mode de fusion (1 octet)
      const meta = new Uint8Array(7);
      const mv = new DataView(meta.buffer);
      mv.setUint8(0, layer.visible ? 1 : 0);
      mv.setFloat32(1, layer.opacity, true);
      mv.setUint8(5, (layer.lockAlpha ? 1 : 0) | (layer.clip ? 2 : 0));
      mv.setUint8(6, Math.max(0, BLEND_MODES.findIndex((b) => b[0] === (layer.blend || 'normal'))));
      chunks.push(meta);

      const png = await canvasToPngBytes(layer.canvas);
      const len = new Uint32Array([png.length]);
      chunks.push(new Uint8Array(len.buffer));
      chunks.push(png);
    }

    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }

  async function parseProject(buffer) {
    const buf = buffer instanceof ArrayBuffer ? buffer : buffer.buffer;
    if (buf.byteLength < 24) throw new Error('fichier trop court');
    const dv = new DataView(buf);
    const magic = new Uint8Array(buf, 0, 4);
    const isStrok = magic[0] === PROJECT_MAGIC[0] && magic[1] === PROJECT_MAGIC[1] && magic[2] === PROJECT_MAGIC[2] && magic[3] === PROJECT_MAGIC[3];
    const isLegacy = magic[0] === LEGACY_MAGIC[0] && magic[1] === LEGACY_MAGIC[1] && magic[2] === LEGACY_MAGIC[2] && magic[3] === LEGACY_MAGIC[3];
    if (!isStrok && !isLegacy) throw new Error('ce fichier n’est pas une toile .strok');
    const version = dv.getUint32(4, true);
    if (version !== 1 && version !== PROJECT_VERSION) {
      throw new Error('version de format non prise en charge (' + version + ')');
    }
    const w = dv.getUint32(8, true);
    const h = dv.getUint32(12, true);
    if (w < 64 || h < 64 || w > 8192 || h > 8192) {
      throw new Error('taille non prise en charge (' + w + '×' + h + ')');
    }
    const active = dv.getUint32(16, true);
    const count = dv.getUint32(20, true);
    if (count < 1 || count > MAX_LAYERS) throw new Error('nombre de calques invalide (' + count + ')');

    const dec = new TextDecoder();
    const layers = [];
    let off = 24;
    for (let i = 0; i < count; i++) {
      if (off + 2 > buf.byteLength) throw new Error('fichier incomplet');
      const nameLen = dv.getUint16(off, true);
      off += 2;
      if (off + nameLen + 5 > buf.byteLength) throw new Error('fichier incomplet');
      const name = dec.decode(new Uint8Array(buf, off, nameLen));
      off += nameLen;
      const visible = dv.getUint8(off) !== 0;
      off += 1;
      const opacity = dv.getFloat32(off, true);
      off += 4;
      let flags = 0;
      let blendId = 'normal';
      if (version >= 2) {
        if (off + 2 > buf.byteLength) throw new Error('fichier incomplet');
        flags = dv.getUint8(off);
        const bi = dv.getUint8(off + 1);
        off += 2;
        if (BLEND_MODES[bi]) blendId = BLEND_MODES[bi][0];
      }
      if (off + 4 > buf.byteLength) throw new Error('fichier incomplet');
      const pngLen = dv.getUint32(off, true);
      off += 4;
      if (off + pngLen > buf.byteLength) throw new Error('fichier incomplet');
      const pngBytes = new Uint8Array(buf, off, pngLen);
      off += pngLen;

      let bitmap;
      try {
        bitmap = await createImageBitmap(new Blob([pngBytes], { type: 'image/png' }));
      } catch (_) {
        throw new Error('image du calque ' + (i + 1) + ' illisible');
      }
      const layer = createLayer(name || 'Calque ' + (i + 1), w, h);
      layer.ctx.drawImage(bitmap, 0, 0, w, h);
      if (bitmap.close) bitmap.close();
      layer.visible = visible;
      layer.opacity = Math.min(1, Math.max(0, Number.isFinite(opacity) ? opacity : 1));
      layer.lockAlpha = !!(flags & 1);
      layer.clip = !!(flags & 2);
      if (BLEND_OPS[blendId]) layer.blend = blendId;
      updateThumb(layer);
      layers.push(layer);
    }
    return { layers, active: Math.min(active, layers.length - 1), w, h };
  }

  function downloadBytes(bytes, name) {
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function suggestedName() {
    const n = (project && project.name) || 'dessin.strok';
    return /\.(strok|xpen)$/i.test(n) ? n : n + '.strok';
  }

  async function saveProject(saveAs) {
    if (!project || state.drawing) return false;
    if (selTransform) commitSelTransform();
    try {
      const bytes = await serializeProject();
      const invoke = tauriInvoke();
      if (invoke) {
        const path = await invoke('save_project', {
          currentPath: saveAs ? null : project.path,
          suggested: saveAs ? 'dessin.strok' : suggestedName(),
          data: bytesToBase64(bytes),
        });
        if (!path) return false;
        project.path = path;
        project.name = baseName(path);
        project.modified = false;
        markDocSaved();
        touchRecentFile(path, project.name, makeThumbnail());
        updateTitle();
        toast('Toile enregistrée : ' + project.name);
        return true;
      }
      const name = saveAs ? 'dessin.strok' : suggestedName();
      downloadBytes(bytes, name);
      project.path = null;
      project.name = name;
      project.modified = false;
      markDocSaved();
      idbPut(name, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)).catch(() => {});
      touchRecentFile(null, name, makeThumbnail());
      updateTitle();
      toast('Toile enregistrée : ' + name);
      return true;
    } catch (err) {
      toast('Enregistrement impossible : ' + (err && err.message ? err.message : err));
      return false;
    }
  }

  function markDocSaved() {
    const d = cur();
    if (d) d.empty = false;
    renderTabs();
  }

  async function loadBytes(buffer, path, fallbackName) {
    try {
      const parsed = await parseProject(buffer);
      const name = path ? baseName(path) : fallbackName || 'dessin.strok';
      // Réutilise l'onglet vierge « Sans titre » s'il est seul et non modifié.
      if (cur() && cur().empty && !cur().project.modified && docs.length === 1) {
        docs = [];
        activeDocId = null;
        project = null;
      }
      const doc = addDoc({
        layers: parsed.layers,
        activeIdx: parsed.active,
        name,
        path: path || null,
        empty: false,
        w: parsed.w,
        h: parsed.h,
      });
      if (!tauriInvoke()) {
        const copy = buffer instanceof ArrayBuffer ? buffer.slice(0) : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
        idbPut(name, copy).catch(() => {});
      }
      showEditor();
      activateDoc(doc);
      fitPaper();
      resetView();
      touchRecentFile(path || null, name, makeThumbnail());
      toast('Toile ouverte : ' + name);
    } catch (err) {
      toast('Ouverture impossible : ' + (err && err.message ? err.message : err));
    }
  }

  function newDocument(name, w, h) {
    const nw = Math.max(64, Math.min(8192, Math.round(w || DEFAULT_W)));
    const nh = Math.max(64, Math.min(8192, Math.round(h || DEFAULT_H)));
    setDocSize(nw, nh);
    const layer = makeBlankLayer();
    const doc = addDoc({
      layers: [layer],
      activeIdx: 0,
      name: name || null,
      path: null,
      empty: true,
      w: nw,
      h: nh,
    });
    showEditor();
    activateDoc(doc);
    fitPaper();
  }

  // ---------- Nouveau document : formats proposés ----------
  const DOC_PRESETS = [
    { name: 'Toile', w: 1920, h: 1200 },
    { name: 'Écran HD', w: 1920, h: 1080 },
    { name: 'Carré', w: 1600, h: 1600 },
    { name: 'A4 paysage', w: 1754, h: 1240 },
    { name: 'A4 portrait', w: 1240, h: 1754 },
    { name: 'Bande dessinée', w: 1600, h: 2400 },
    { name: 'Affiche', w: 1200, h: 1800 },
    { name: 'Bannière web', w: 1600, h: 600 },
  ];
  let newDocPreset = 0;

  function openNewDocDialog() {
    if (state.drawing) return;
    if (!$('#textModal').hidden) closeTextDialog();
    $('#newDocName').value = 'Sans titre';
    $('#newDocHint').textContent = 'Taille en pixels (64 à 8192).';
    $('#newDocHint').classList.remove('bad');
    selectNewDocPreset(0);
    $('#newDocModal').hidden = false;
    setTimeout(() => {
      const el = $('#newDocName');
      if (el) {
        el.focus();
        el.select();
      }
    }, 30);
  }

  function closeNewDocDialog() {
    $('#newDocModal').hidden = true;
  }

  function selectNewDocPreset(i) {
    newDocPreset = i;
    const p = DOC_PRESETS[i];
    if (p) {
      $('#newDocW').value = p.w;
      $('#newDocH').value = p.h;
    }
    renderNewDocPresets();
    updateOrientButtons();
  }

  function renderNewDocPresets() {
    const box = $('#newDocPresets');
    if (!box) return;
    box.innerHTML = '';
    DOC_PRESETS.forEach((p, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'newdoc-preset' + (i === newDocPreset ? ' active' : '');
      const icon = document.createElement('span');
      icon.className = 'newdoc-preset-icon';
      const shape = document.createElement('span');
      shape.className = 'newdoc-preset-shape';
      const r = p.w / p.h;
      if (r >= 1) {
        shape.style.width = '52px';
        shape.style.height = Math.max(16, Math.round(52 / r)) + 'px';
      } else {
        shape.style.height = '46px';
        shape.style.width = Math.max(16, Math.round(46 * r)) + 'px';
      }
      icon.appendChild(shape);
      const name = document.createElement('span');
      name.className = 'newdoc-preset-name';
      name.textContent = p.name;
      const size = document.createElement('span');
      size.className = 'newdoc-preset-size';
      size.textContent = p.w + ' × ' + p.h + ' px';
      btn.append(icon, name, size);
      btn.addEventListener('click', () => selectNewDocPreset(i));
      box.appendChild(btn);
    });
  }

  function newDocDims() {
    const w = Math.round(Number($('#newDocW').value));
    const h = Math.round(Number($('#newDocH').value));
    return { w: Number.isFinite(w) ? w : 0, h: Number.isFinite(h) ? h : 0 };
  }

  function updateOrientButtons() {
    const d = newDocDims();
    $('#newDocLand').classList.toggle('active', d.w >= d.h);
    $('#newDocPort').classList.toggle('active', d.h > d.w);
  }

  function setNewDocOrientation(landscape) {
    const d = newDocDims();
    if (!d.w || !d.h) return;
    const a = Math.max(d.w, d.h);
    const b = Math.min(d.w, d.h);
    $('#newDocW').value = landscape ? a : b;
    $('#newDocH').value = landscape ? b : a;
    newDocPreset = -1;
    renderNewDocPresets();
    updateOrientButtons();
  }

  function createDocFromDialog() {
    const d = newDocDims();
    const hint = $('#newDocHint');
    if (d.w < 64 || d.h < 64 || d.w > 8192 || d.h > 8192) {
      hint.textContent = 'Largeur et hauteur : entre 64 et 8192 pixels.';
      hint.classList.add('bad');
      return;
    }
    const name = $('#newDocName').value.trim() || 'Sans titre';
    closeNewDocDialog();
    newDocument(name, d.w, d.h);
  }

  function openDialog() {
    if (state.drawing) return;
    const invoke = tauriInvoke();
    if (invoke) {
      invoke('pick_open_project')
        .then((res) => {
          if (!res) return;
          loadBytes(base64ToBytes(res.data), res.path);
        })
        .catch((err) => toast('Ouverture impossible : ' + err));
    } else {
      const input = $('#fileInput');
      input.value = '';
      input.click();
    }
  }

  function loadRecentFiles() {
    try {
      const raw = localStorage.getItem(RECENT_FILES_KEY);
      const list = raw ? JSON.parse(raw) : [];
      recentFiles = [];
      if (Array.isArray(list)) {
        for (const item of list) {
          if (typeof item === 'string') {
            recentFiles.push({ path: item, name: baseName(item), thumb: null, time: 0 });
          } else if (item && typeof item === 'object' && (typeof item.path === 'string' || typeof item.name === 'string')) {
            const p = typeof item.path === 'string' ? item.path : null;
            recentFiles.push({
              path: p,
              name: typeof item.name === 'string' ? item.name : baseName(p),
              thumb: typeof item.thumb === 'string' ? item.thumb : null,
              time: Number(item.time) || 0,
            });
          }
        }
      }
      recentFiles = recentFiles.slice(0, 12);
    } catch (_) {
      recentFiles = [];
    }
  }

  function saveRecentFiles() {
    try {
      localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(recentFiles));
    } catch (_) { /* ignore */ }
  }

  function makeThumbnail() {
    try {
      const c = document.createElement('canvas');
      c.width = 384;
      c.height = Math.max(96, Math.min(384, Math.round(384 * (DH / DW))));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      for (const layer of state.layers) {
        if (!layer.visible) continue;
        ctx.globalAlpha = layer.opacity;
        ctx.drawImage(layer.canvas, 0, 0, c.width, c.height);
      }
      ctx.globalAlpha = 1;
      return c.toDataURL('image/jpeg', 0.72);
    } catch (_) {
      return null;
    }
  }

  function recentKey(entry) {
    return entry.path ? entry.path : 'local:' + entry.name;
  }

  function touchRecentFile(path, name, thumb) {
    const entry = {
      path: path || null,
        name: name || baseName(path || 'dessin.strok'),
      thumb: thumb || null,
      time: Date.now(),
    };
    const key = recentKey(entry);
    recentFiles = [entry, ...recentFiles.filter((e) => recentKey(e) !== key)].slice(0, 12);
    saveRecentFiles();
    renderHomeRecent();
  }

  function removeRecentFile(path) {
    recentFiles = recentFiles.filter((e) => e.path !== path);
    saveRecentFiles();
    renderHomeRecent();
  }

  function openRecent(entry) {
    const invoke = tauriInvoke();
    if (!invoke) {
      if (entry.path) {
        toast('Ouvre cette toile depuis l’application installée.');
        return;
      }
      idbGet(entry.name)
        .then((buf) => {
          if (!buf) {
            toast('Cette toile n’est plus dans le navigateur. Ouvre ton fichier .strok.');
            return;
          }
          loadBytes(buf, null, entry.name);
        })
        .catch(() => toast('Ouverture impossible : stockage du navigateur indisponible'));
      return;
    }
    if (!entry.path) {
      toast('Ouvre cette toile depuis l’application installée.');
      return;
    }
    invoke('read_project', { path: entry.path })
      .then((res) => loadBytes(base64ToBytes(res.data), res.path || entry.path))
      .catch((err) => {
        toast('Ouverture impossible : ' + err);
        removeRecentFile(entry.path);
      });
  }

  function timeAgo(ts) {
    if (!ts) return '';
    const diff = Date.now() - ts;
    if (diff < 60000) return 'à l’instant';
    const min = Math.floor(diff / 60000);
    if (min < 60) return 'il y a ' + min + ' min';
    const h = Math.floor(min / 60);
    if (h < 24) return 'il y a ' + h + (h === 1 ? ' heure' : ' heures');
    const d = Math.floor(h / 24);
    if (d === 1) return 'hier';
    if (d < 30) return 'il y a ' + d + ' jours';
    return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderHomeRecent() {
    const box = $('#homeRecent');
    if (!box) return;
    box.innerHTML = '';
    const count = $('#homeCount');
    if (count) {
      count.textContent = recentFiles.length
        ? recentFiles.length + (recentFiles.length === 1 ? ' toile' : ' toiles')
        : '';
    }
    if (!recentFiles.length) {
      const p = document.createElement('p');
      p.className = 'home-empty';
      p.textContent = 'Aucune toile récente. Clique sur « Nouveau fichier » pour commencer.';
      box.appendChild(p);
      return;
    }
    for (const entry of recentFiles) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'home-card';
      card.title = entry.path || entry.name;

      const thumb = document.createElement('span');
      thumb.className = 'home-card-thumb';
      if (entry.thumb) {
        const img = document.createElement('img');
        img.src = entry.thumb;
        img.alt = '';
        thumb.appendChild(img);
      } else {
        thumb.innerHTML = '<svg class="icon"><use href="#i-pen"/></svg>';
      }
      const badge = document.createElement('span');
      badge.className = 'home-card-badge';
      badge.innerHTML = '<svg class="icon"><use href="#i-pen"/></svg>';
      thumb.appendChild(badge);

      const body = document.createElement('span');
      body.className = 'home-card-body';
      const name = document.createElement('span');
      name.className = 'home-card-name';
      name.textContent = entry.name;
      const meta = document.createElement('span');
      meta.className = 'home-card-meta';
      meta.textContent = ['.strok', timeAgo(entry.time)].filter(Boolean).join(' • ');
      const loc = document.createElement('span');
      loc.className = 'home-card-loc';
      loc.innerHTML = '<svg class="icon"><use href="#i-monitor"/></svg>';
      loc.appendChild(document.createTextNode(entry.path ? 'Sur l’ordinateur' : 'Dans le navigateur'));
      body.append(name, meta, loc);

      card.append(thumb, body);
      card.addEventListener('click', () => openRecent(entry));
      box.appendChild(card);
    }
  }

  function showHome() {
    if (state.drawing) return;
    $('#app').hidden = true;
    $('#home').hidden = false;
    renderHomeRecent();
    updateTitle();
  }

  function showEditor() {
    $('#home').hidden = true;
    $('#app').hidden = false;
    fitPaper();
    updateTitle();
  }

  function showConfirm(mode, title, text, saveLabel, discardLabel) {
    modalMode = mode;
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = text;
    $('#confirmSave').textContent = saveLabel;
    $('#confirmDiscard').textContent = discardLabel;
    $('#confirmCancel').textContent = 'Annuler';
    $('#confirmModal').hidden = false;
  }

  function guard(action) {
    if (state.drawing) return;
    if (project && project.modified) {
      pendingAction = action;
      pendingUpdate = null;
      showConfirm(
        'leave',
        'Modifications non enregistrées',
        'Cette toile contient des modifications non enregistrées.',
        'Enregistrer',
        'Ne pas enregistrer'
      );
      return;
    }
    action();
  }

  // Appelé par updater.js avant d'installer une mise à jour.
  function requestUpdateInstall(install) {
    if (state.drawing) return;
    if (!project.modified) {
      install();
      return;
    }
    pendingAction = null;
    pendingUpdate = install;
    showConfirm(
      'update',
      'Mise à jour',
      'Votre toile contient des modifications non enregistrées. Êtes-vous sûr de vouloir faire la mise à jour sans enregistrer votre projet ?',
      'Enregistrer et installer',
      'Installer sans enregistrer'
    );
  }
  window.__strokRequestUpdate = requestUpdateInstall;

  function closeConfirm() {
    $('#confirmModal').hidden = true;
    pendingAction = null;
    pendingUpdate = null;
    modalMode = 'leave';
  }

  function cancelPending() {
    homeQueue = null;
    closeConfirm();
  }

  /* ============================================================
     Onglets : plusieurs toiles ouvertes en même temps
     ============================================================ */
  function cur() {
    return docs.find((d) => d.id === activeDocId) || null;
  }

  function makeBlankLayer() {
    const layer = createLayer('Calque 1');
    updateThumb(layer);
    return layer;
  }

  function addDoc({ layers, activeIdx, name, path, empty, w, h }) {
    const idx = Math.max(0, Math.min(activeIdx || 0, layers.length - 1));
    const doc = {
      id: ++docUid,
      empty: !!empty,
      w: w || DEFAULT_W,
      h: h || DEFAULT_H,
      project: { path: path || null, name: name || null, modified: false },
      layers,
      activeId: layers[idx].id,
      history: [],
      hIndex: -1,
      view: { zoom: 1, panX: 0, panY: 0 },
    };
    docs.push(doc);
    return doc;
  }

  function stashActive() {
    const d = cur();
    if (!d) return;
    d.layers = state.layers;
    d.activeId = state.activeId;
    d.history = history;
    d.hIndex = hIndex;
    d.view = { zoom: viewState.zoom, panX: viewState.panX, panY: viewState.panY };
  }

  function activateDoc(doc) {
    if (!doc) return;
    if (selTransform) cancelSelTransform();
    const prev = cur();
    if (prev && prev.id !== doc.id) stashActive();
    activeDocId = doc.id;
    project = doc.project;
    setDocSize(doc.w, doc.h);
    fitPaper();
    state.layers = doc.layers;
    state.activeId = doc.activeId;
    history = doc.history;
    hIndex = doc.hIndex;
    stroke = null;
    state.drawing = false;
    state.eraseMode = false;
    state.selection = null;
    selectDrag = null;
    viewState.zoom = doc.view.zoom;
    viewState.panX = doc.view.panX;
    viewState.panY = doc.view.panY;
    ensureActive();
    refreshLayers();
    updateHistoryButtons();
    render();
    clampPan();
    applyView();
    updateRingSize();
    updateTitle();
    renderTabs();
  }

  function switchDoc(id) {
    if (id === activeDocId || state.drawing) return;
    const doc = docs.find((d) => d.id === id);
    if (doc) activateDoc(doc);
  }

  function cycleTab(dir) {
    if (docs.length < 2 || state.drawing) return;
    const i = docs.findIndex((d) => d.id === activeDocId);
    const next = docs[(i + dir + docs.length) % docs.length];
    activateDoc(next);
  }

  function docName(doc) {
    return (doc.project.name || 'Sans titre').replace(/\.(strok|xpen)$/i, '');
  }

  function renderTabs() {
    const bar = $('#tabsBar');
    if (!bar) return;
    bar.innerHTML = '';
    for (const doc of docs) {
      const tab = document.createElement('div');
      tab.className = 'tab' + (doc.id === activeDocId ? ' active' : '') + (doc.project.modified ? ' modified' : '');
      tab.title = doc.project.path || doc.project.name || 'Sans titre';
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'tab-label';
      label.textContent = (doc.project.modified ? '• ' : '') + docName(doc);
      label.addEventListener('click', () => switchDoc(doc.id));
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'tab-close';
      close.title = 'Fermer l’onglet (Ctrl+W)';
      close.textContent = '×';
      close.addEventListener('click', (e) => {
        e.stopPropagation();
        closeTab(doc.id);
      });
      tab.append(label, close);
      bar.appendChild(tab);
    }
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'tab-add';
    add.title = 'Nouvel onglet (Ctrl+N)';
    add.textContent = '+';
    add.addEventListener('click', () => openNewDocDialog());
    bar.appendChild(add);
  }

  function closeTab(id) {
    if (state.drawing || !id) return;
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) return;
    const doc = docs[idx];
    const doClose = () => {
      const i = docs.findIndex((d) => d.id === id);
      if (i < 0) return;
      docs.splice(i, 1);
      if (!docs.length) {
        goHomeNow();
        return;
      }
      if (activeDocId === id) {
        activeDocId = null;
        project = null;
        activateDoc(docs[Math.min(i, docs.length - 1)]);
      } else {
        renderTabs();
      }
    };
    if (doc.project.modified) {
      if (activeDocId !== id) activateDoc(doc);
      pendingAction = doClose;
      pendingUpdate = null;
      homeQueue = null;
      showConfirm(
        'leave',
        'Modifications non enregistrées',
        'La toile « ' + docName(doc) + ' » contient des modifications non enregistrées.',
        'Enregistrer',
        'Ne pas enregistrer'
      );
      return;
    }
    doClose();
  }

  function goHomeNow() {
    if (selTransform) cancelSelTransform();
    docs = [];
    activeDocId = null;
    project = null;
    homeQueue = null;
    state.layers = [];
    history = [];
    hIndex = -1;
    stroke = null;
    state.drawing = false;
    state.selection = null;
    selectDrag = null;
    renderTabs();
    showHome();
  }

  function requestHome() {
    if (state.drawing) return;
    const modified = docs.filter((d) => d.project.modified);
    if (!modified.length) {
      goHomeNow();
      return;
    }
    homeQueue = { docs: modified, index: 0 };
    askNextHome();
  }

  function askNextHome() {
    if (!homeQueue) return;
    if (homeQueue.index >= homeQueue.docs.length) {
      homeQueue = null;
      goHomeNow();
      return;
    }
    const doc = homeQueue.docs[homeQueue.index];
    if (activeDocId !== doc.id) activateDoc(doc);
    pendingAction = () => {
      if (!homeQueue) return;
      homeQueue.index++;
      askNextHome();
    };
    pendingUpdate = null;
    showConfirm(
      'leave',
      'Modifications non enregistrées',
      'La toile « ' + docName(doc) + ' » contient des modifications non enregistrées.',
      'Enregistrer',
      'Ne pas enregistrer'
    );
  }

  /* ============================================================
     Actions de menu
     ============================================================ */
  function toggleActiveLayerVisibility() {
    const layer = activeLayer();
    if (!layer || state.drawing) return;
    layer.visible = !layer.visible;
    setModified(true);
    refreshLayers();
    render();
  }

  function toggleActiveLayerLock() {
    const layer = activeLayer();
    if (!layer || state.drawing) return;
    layer.lockAlpha = !layer.lockAlpha;
    setModified(true);
    refreshLayers();
    render();
  }

  function toggleActiveLayerClip() {
    const layer = activeLayer();
    if (!layer || state.drawing) return;
    layer.clip = !layer.clip;
    setModified(true);
    refreshLayers();
    render();
  }

  function togglePanel() {
    $('#app').classList.toggle('hide-panel');
    fitPaper();
  }

  function quitApp() {
    const invoke = tauriInvoke();
    if (invoke) invoke('quit_app').catch(() => window.close());
    else window.close();
  }

  function openTextDialog() {
    if (state.drawing || !activeLayer()) return;
    if (selTransform) commitSelTransform();
    $('#textInput').value = '';
    $('#textModal').hidden = false;
    setTimeout(() => $('#textInput').focus(), 30);
  }

  function closeTextDialog() {
    $('#textModal').hidden = true;
  }

  function addTextFromDialog() {
    const txt = $('#textInput').value.trim();
    closeTextDialog();
    if (!txt) return;
    const layer = activeLayer();
    if (!layer) return;
    if (!layer.visible) {
      layer.visible = true;
      refreshLayers();
    }
    const size = Math.max(28, Math.round(state.size * 3.2));
    layer.ctx.save();
    layer.ctx.globalAlpha = state.opacity;
    layer.ctx.fillStyle = state.color;
    layer.ctx.font = '600 ' + size + 'px system-ui, "Segoe UI", Roboto, sans-serif';
    layer.ctx.textAlign = 'center';
    layer.ctx.textBaseline = 'middle';
    layer.ctx.fillText(txt, DW / 2, DH / 2, DW * 0.9);
    layer.ctx.restore();
    updateThumb(layer);
    pushHistory({ type: 'pixel', layerId: layer.id, after: layer.ctx.getImageData(0, 0, DW, DH) });
    render();
    toast('Texte ajouté');
  }

  /* ============================================================
     Barre de menus
     ============================================================ */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function closeMenu() {
    if (openMenu === null) return;
    openMenu = null;
    renderMenubar();
  }

  function menuItems() {
    const hasDoc = () => !!cur();
    const activeItems = docs.map((d) => ({
      label: docName(d),
      check: () => d.id === activeDocId,
      run: () => {
        if (!$('#home').hidden) showEditor();
        switchDoc(d.id);
      },
    }));
    return [
      {
        label: 'Fichier',
        items: () => [
          { label: 'Nouveau projet', shortcut: 'Ctrl+N', run: () => openNewDocDialog() },
          { label: 'Ouvrir…', shortcut: 'Ctrl+O', run: () => openDialog() },
          { label: 'Importer une image ou un PDF…', run: () => importFromDialog() },
          { sep: true },
          { label: 'Enregistrer', shortcut: 'Ctrl+S', run: () => saveProject(false), enabled: hasDoc },
          { label: 'Enregistrer sous…', shortcut: 'Ctrl+Maj+S', run: () => saveProject(true), enabled: hasDoc },
          { label: 'Exporter en PNG', shortcut: 'Ctrl+E', run: () => exportPNG(), enabled: hasDoc },
          { sep: true },
          { label: 'Fermer l’onglet', shortcut: 'Ctrl+W', run: () => closeTab(activeDocId), enabled: hasDoc },
          { label: 'Accueil', run: () => requestHome(), enabled: () => !!docs.length },
          { sep: true },
          { label: 'Quitter', run: () => quitApp() },
        ],
      },
      {
        label: 'Édition',
        items: () => [
          { label: 'Annuler', shortcut: 'Ctrl+Z', run: undo, enabled: () => hasDoc() && hIndex >= 0 },
          { label: 'Rétablir', shortcut: 'Ctrl+Maj+Z', run: redo, enabled: () => hasDoc() && hIndex < history.length - 1 },
          { sep: true },
          { label: 'Effacer le calque', shortcut: 'Suppr', run: clearActiveLayer, enabled: hasDoc },
        ],
      },
      {
        label: 'Objet',
        items: () => [
          { label: 'Nouveau calque', run: addLayer, enabled: () => hasDoc() && state.layers.length < MAX_LAYERS },
          { label: 'Supprimer le calque', run: deleteActiveLayer, enabled: () => hasDoc() && state.layers.length > 1 },
          { label: 'Afficher / masquer le calque', run: toggleActiveLayerVisibility, enabled: hasDoc },
          { label: 'Verrouiller les pixels transparents', check: () => !!(activeLayer() && activeLayer().lockAlpha), run: toggleActiveLayerLock, enabled: hasDoc },
          { label: 'Échelle de découpage', check: () => !!(activeLayer() && activeLayer().clip), run: toggleActiveLayerClip, enabled: hasDoc },
        ],
      },
      {
        label: 'Texte',
        items: () => [
          { label: 'Ajouter un texte…', run: openTextDialog, enabled: hasDoc },
        ],
      },
      {
        label: 'Sélection',
        items: () => [
          { label: 'Tout sélectionner', shortcut: 'Ctrl+A', run: selectAll, enabled: hasDoc },
          { label: 'Aucune sélection', shortcut: 'Ctrl+D', run: clearSelection, enabled: () => hasDoc() && !!state.selection },
          { sep: true },
          { label: 'Effacer la sélection', shortcut: 'Suppr', run: clearActiveLayer, enabled: () => hasDoc() && !!state.selection },
        ],
      },
      {
        label: 'Affichage',
        items: () => [
          { label: 'Zoom avant', shortcut: 'Ctrl +', run: () => zoomCenter(1.25), enabled: hasDoc },
          { label: 'Zoom arrière', shortcut: 'Ctrl -', run: () => zoomCenter(1 / 1.25), enabled: hasDoc },
          { label: 'Taille réelle (100 %)', shortcut: 'Ctrl+0', run: resetView, enabled: hasDoc },
          { sep: true },
          { label: 'Panneau des réglages', check: () => !$('#app').classList.contains('hide-panel'), run: togglePanel, enabled: hasDoc },
          { label: 'Plein écran', shortcut: 'F11', run: toggleFullscreen },
        ],
      },
      {
        label: 'Fenêtre',
        items: () => [
          { label: 'Nouvel onglet', shortcut: 'Ctrl+N', run: () => openNewDocDialog() },
          { label: 'Fermer l’onglet', shortcut: 'Ctrl+W', run: () => closeTab(activeDocId), enabled: hasDoc },
          { sep: true },
          ...activeItems,
        ],
      },
    ];
  }

  function renderMenubar() {
    const bar = $('#menubar');
    if (!bar) return;
    bar.innerHTML = '';
    menuItems().forEach((menu, i) => {
      const root = document.createElement('div');
      root.className = 'menu-root';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-btn' + (openMenu === i ? ' open' : '');
      btn.textContent = menu.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openMenu = openMenu === i ? null : i;
        renderMenubar();
      });
      btn.addEventListener('mouseenter', () => {
        if (openMenu !== null && openMenu !== i) {
          openMenu = i;
          renderMenubar();
        }
      });
      root.appendChild(btn);
      if (openMenu === i) {
        const dd = document.createElement('div');
        dd.className = 'menu-drop';
        dd.addEventListener('click', (e) => e.stopPropagation());
        for (const it of menu.items()) {
          if (it.sep) {
            const s = document.createElement('div');
            s.className = 'menu-sep';
            dd.appendChild(s);
            continue;
          }
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'menu-item';
          b.disabled = it.enabled ? !it.enabled() : false;
          const check = it.check ? it.check() : false;
          b.innerHTML =
            '<span class="menu-check">' + (check ? '✓' : '') + '</span>' +
            '<span class="menu-text">' + escapeHtml(it.label) + '</span>' +
            (it.shortcut ? '<span class="menu-short">' + escapeHtml(it.shortcut) + '</span>' : '');
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            openMenu = null;
            renderMenubar();
            if (it.run) it.run();
          });
          dd.appendChild(b);
        }
        root.appendChild(dd);
      }
      bar.appendChild(root);
    });
  }

  function runPending() {
    const action = pendingAction;
    const upd = pendingUpdate;
    const mode = modalMode;
    closeConfirm();
    if (mode === 'update') {
      if (upd) upd();
    } else if (action) {
      action();
    }
  }

  /* ============================================================
     Réglages sauvegardés
     ============================================================ */
  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tool: state.tool,
        toolByGroup: state.toolByGroup,
        color: state.color,
        size: state.size,
        opacity: state.opacity,
        smoothing: state.smoothing,
        pressure: state.pressure,
        palmReject: state.palmReject,
        recent,
        color2: state.color2,
        palettes,
        activePalette: activePaletteName,
      }));
    } catch (_) { /* ignore */ }
  }

  function defaultToolByGroup() {
    const map = {};
    for (const id of Object.keys(TOOLS)) {
      const g = TOOLS[id].group;
      if (!map[g]) map[g] = id;
    }
    return map;
  }

  function loadSettings() {
    palettes = DEFAULT_PALETTES.map((p) => ({ name: p.name, colors: p.colors.slice() }));
    activePaletteName = palettes[0].name;
    state.toolByGroup = defaultToolByGroup();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      if (TOOLS[d.tool]) state.tool = d.tool;
      if (d.toolByGroup && typeof d.toolByGroup === 'object') {
        for (const g of Object.keys(GROUPS)) {
          const id = d.toolByGroup[g];
          if (typeof id === 'string' && TOOLS[id] && TOOLS[id].group === g) state.toolByGroup[g] = id;
        }
      }
      if (normalizeHex(d.color)) state.color = normalizeHex(d.color);
      if (normalizeHex(d.color2)) state.color2 = normalizeHex(d.color2);
      if (Number.isFinite(d.size)) state.size = Math.min(120, Math.max(1, d.size));
      if (Number.isFinite(d.opacity)) state.opacity = Math.min(1, Math.max(0.01, d.opacity));
      if (Number.isFinite(d.smoothing)) state.smoothing = Math.min(1, Math.max(0, d.smoothing));
      if (typeof d.pressure === 'boolean') state.pressure = d.pressure;
      if (typeof d.palmReject === 'boolean') state.palmReject = d.palmReject;
      if (Array.isArray(d.recent)) {
        recent = d.recent.filter((c) => normalizeHex(c)).map(normalizeHex).slice(0, 8);
      }
      if (Array.isArray(d.palettes)) {
        const loaded = [];
        for (const p of d.palettes) {
          if (!p || typeof p.name !== 'string' || !Array.isArray(p.colors)) continue;
          const colors = p.colors.filter((c) => normalizeHex(c)).map(normalizeHex);
          const unique = colors.filter((c, i) => colors.indexOf(c) === i);
          loaded.push({ name: p.name.slice(0, 40), colors: unique });
        }
        if (loaded.length) palettes = loaded;
      }
      if (typeof d.activePalette === 'string' && palettes.some((p) => p.name === d.activePalette)) {
        activePaletteName = d.activePalette;
      }
    } catch (_) { /* ignore */ }
  }

  /* ============================================================
     Boutique de pinceaux (packs à télécharger)
     ============================================================ */
  let installedPacks = [];
  let shopCatalog = null;
  let shopBusy = false;

  function sanitizeBrush(raw, pack) {
    if (!raw || typeof raw !== 'object') return null;
    const group = String(raw.group || '');
    if (!GROUPS[group]) return null;
    const kind = String(raw.kind || '');
    if (!BRUSH_KINDS.includes(kind)) return null;
    const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    const cfg = {
      group,
      label: String(raw.label || 'Pinceau').slice(0, 40),
      kind,
      pack: pack.id,
    };
    cfg.spacing = num(raw.spacing, 0.02, 1, 0.15);
    cfg.flow = num(raw.flow, 0.01, 1, 0.5);
    if (raw.soft !== undefined) cfg.soft = num(raw.soft, 0, 1, 0);
    if (raw.taper !== undefined) cfg.taper = num(raw.taper, 0, 2, 0);
    if (raw.jitter !== undefined) cfg.jitter = num(raw.jitter, 0, 1.5, 0);
    if (raw.angle !== undefined) cfg.angle = num(raw.angle, -180, 180, 0);
    if (raw.spread !== undefined) cfg.spread = num(raw.spread, 0.2, 2.5, 1.15);
    if (raw.dotBase !== undefined) cfg.dotBase = num(raw.dotBase, 0.02, 0.5, 0.075);
    if (Array.isArray(raw.sizePressure) && raw.sizePressure.length === 2) {
      cfg.sizePressure = [num(raw.sizePressure[0], 0.01, 1, 0.2), num(raw.sizePressure[1], 0.01, 1, 1)];
    } else {
      cfg.sizePressure = [0.2, 1];
    }
    if (raw.erase) cfg.erase = true;
    return cfg;
  }

  function applyPack(pack) {
    const groups = pack.groups && typeof pack.groups === 'object' ? pack.groups : {};
    for (const [gid, g] of Object.entries(groups)) {
      if (!/^[a-z][a-z0-9_]{1,20}$/.test(gid) || GROUPS[gid]) continue;
      const icon = g && GROUP_ICONS.includes(g.icon) ? g.icon : 'i-brush';
      GROUPS[gid] = { label: String((g && g.label) || gid).slice(0, 24), key: '', icon, custom: true };
    }
    let n = 0;
    for (const [bid, raw] of Object.entries(pack.brushes || {})) {
      const cfg = sanitizeBrush(raw, pack);
      if (!cfg) continue;
      TOOLS['p_' + pack.id + '_' + bid] = cfg;
      n++;
    }
    return n;
  }

  function normalizePack(raw) {
    if (!raw || typeof raw !== 'object' || !raw.brushes || typeof raw.brushes !== 'object') {
      throw new Error('format');
    }
    const id = String(raw.id || ('pack' + Date.now())).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || ('pack' + Date.now());
    return {
      format: 'strok-brushes',
      version: 1,
      id,
      name: String(raw.name || 'Pack de pinceaux').slice(0, 60),
      author: String(raw.author || '').slice(0, 40),
      description: String(raw.description || '').slice(0, 220),
      groups: raw.groups && typeof raw.groups === 'object' ? raw.groups : {},
      brushes: raw.brushes,
    };
  }

  function savePacks() {
    try {
      localStorage.setItem(PACKS_KEY, JSON.stringify(installedPacks));
    } catch (_) { /* ignore */ }
  }

  function loadPacks() {
    installedPacks = [];
    try {
      const raw = localStorage.getItem(PACKS_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      for (const p of arr) {
        try {
          const pack = normalizePack(p);
          applyPack(pack);
          installedPacks.push(pack);
        } catch (_) { /* pack invalide ignoré */ }
      }
    } catch (_) { /* ignore */ }
  }

  function afterPacksChange() {
    if (!TOOLS[state.tool]) state.tool = 'pen';
    const group = TOOLS[state.tool].group;
    state.toolByGroup[group] = state.tool;
    renderRail();
    renderSubPanel(group);
    view.style.cursor = TOOLS[state.tool].kind === 'picker' ? 'crosshair' : 'none';
    saveSettings();
    if (!$('#shopModal').hidden) renderShopList();
  }

  function uninstallPack(id) {
    const idx = installedPacks.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const pack = installedPacks[idx];
    installedPacks.splice(idx, 1);
    for (const bid of Object.keys(pack.brushes || {})) {
      const key = 'p_' + pack.id + '_' + bid;
      if (TOOLS[key] && TOOLS[key].pack === pack.id) delete TOOLS[key];
    }
    for (const gid of Object.keys(GROUPS)) {
      if (GROUPS[gid].custom && !groupTools(gid).length) delete GROUPS[gid];
    }
    savePacks();
    afterPacksChange();
  }

  function addPack(raw, fallbackId) {
    const pack = normalizePack(raw);
    if (fallbackId) pack.id = String(fallbackId).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || pack.id;
    if (installedPacks.some((p) => p.id === pack.id)) uninstallPack(pack.id);
    const count = applyPack(pack);
    if (!count) throw new Error('vide');
    installedPacks.push(pack);
    savePacks();
    afterPacksChange();
    return { pack, count };
  }

  async function installShopPack(entry, btn) {
    if (shopBusy) return;
    shopBusy = true;
    btn.disabled = true;
    btn.textContent = 'Installation…';
    try {
      const res = await fetch(entry.url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      const { pack, count } = addPack(raw, entry.id);
      if (entry.name && pack.name) { /* garde le nom du pack */ }
      toast(`Pack installé : ${pack.name} (${count} pinceaux)`);
    } catch (err) {
      toast('Installation impossible. Vérifiez la connexion.');
      btn.disabled = false;
      btn.textContent = 'Installer';
    } finally {
      shopBusy = false;
    }
  }

  // Sur petit écran, le sélecteur de couleur retourne dans le panneau des réglages.
  function placeColorDock() {
    const dock = $('#colorDock');
    const panel = $('#panel');
    const sub = $('#subPanel');
    if (!dock || !panel || !sub) return;
    const small = window.matchMedia('(max-width: 680px)').matches;
    if (small) {
      if (dock.parentElement !== panel) panel.insertBefore(dock, panel.firstChild);
      dock.classList.add('in-panel');
    } else {
      if (dock.parentElement !== sub) sub.appendChild(dock);
      dock.classList.remove('in-panel');
    }
  }

  function openExternalUrl(url) {
    try {
      if (window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === 'function') {
        window.__TAURI__.core.invoke('open_url', { url }).catch(() => window.open(url, '_blank', 'noopener'));
        return;
      }
    } catch (_) { /* ignore */ }
    window.open(url, '_blank', 'noopener');
  }

  function openShop() {
    const modal = $('#shopModal');
    if (!modal) return;
    modal.hidden = false;
    renderShop();
  }

  function closeShop() {
    const modal = $('#shopModal');
    if (modal) modal.hidden = true;
  }

  async function renderShop() {
    const list = $('#shopList');
    if (!list) return;
    list.innerHTML = '';
    const msg = document.createElement('p');
    msg.className = 'shop-msg';
    msg.textContent = 'Chargement de la liste des pinceaux…';
    list.appendChild(msg);
    try {
      if (!shopCatalog) {
        const res = await fetch(BRUSH_CATALOG_URL, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !Array.isArray(data.packs)) throw new Error('format');
        shopCatalog = data.packs;
      }
    } catch (_) {
      list.innerHTML = '';
      const err = document.createElement('p');
      err.className = 'shop-msg';
      err.textContent = 'Impossible de charger la liste depuis Internet. Vérifiez la connexion, puis réessayez.';
      list.appendChild(err);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn';
      retry.textContent = 'Réessayer';
      retry.addEventListener('click', () => { shopCatalog = null; renderShop(); });
      list.appendChild(retry);
      return;
    }
    renderShopList();
  }

  function renderShopList() {
    const list = $('#shopList');
    if (!list || !shopCatalog) return;
    list.innerHTML = '';
    for (const entry of shopCatalog) {
      if (!entry || typeof entry !== 'object' || !entry.id || !entry.url) continue;
      const item = document.createElement('div');
      item.className = 'shop-item';
      const main = document.createElement('div');
      main.className = 'shop-item-main';
      const title = document.createElement('strong');
      title.textContent = String(entry.name || entry.id);
      main.appendChild(title);
      if (entry.description) {
        const desc = document.createElement('span');
        desc.textContent = String(entry.description);
        main.appendChild(desc);
      }
      const meta = document.createElement('small');
      meta.textContent = (Number(entry.count) || 0) + ' pinceaux' + (entry.author ? ' · ' + entry.author : '');
      main.appendChild(meta);
      item.appendChild(main);
      const btn = document.createElement('button');
      btn.type = 'button';
      const installed = installedPacks.some((p) => p.id === entry.id);
      btn.className = 'btn' + (installed ? '' : ' primary');
      btn.textContent = installed ? 'Désinstaller' : 'Installer';
      if (installed) {
        btn.addEventListener('click', () => {
          uninstallPack(entry.id);
          toast('Pack retiré : ' + String(entry.name || entry.id));
        });
      } else {
        const url = new URL(String(entry.url), BRUSH_CATALOG_URL).href;
        btn.addEventListener('click', () => installShopPack({ id: entry.id, name: entry.name, url }, btn));
      }
      item.appendChild(btn);
      list.appendChild(item);
    }
  }

  function importPackFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const { pack, count } = addPack(raw);
        toast(`Pack importé : ${pack.name} (${count} pinceaux)`);
      } catch (_) {
        toast('Fichier de pinceaux invalide.');
      }
    };
    reader.onerror = () => toast('Lecture du fichier impossible.');
    reader.readAsText(file);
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

    const group = TOOLS[state.tool].group;
    state.toolByGroup[group] = state.tool;
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === group);
    });
    renderSubPanel(group);
    view.style.cursor = TOOLS[state.tool].kind === 'picker' ? 'crosshair' : 'none';
    syncColorUI();
  }

  /* ============================================================
     Clavier
     ============================================================ */
  function onKeyUp(e) {
    if (e.code === 'Space') {
      spaceDown = false;
      document.body.classList.remove('space-pan');
      if (!panStart) hidePanCursor();
    }
  }

  function onKeyDown(e) {
    const t = e.target;
    const typing = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox'));
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (!$('#newDocModal').hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeNewDocDialog();
      }
      return;
    }

    if (e.key === 'Escape') {
      if (selTransform && !state.drawing) {
        cancelSelTransform();
        return;
      }
      if (!$('#textModal').hidden) {
        closeTextDialog();
        return;
      }
      if (openMenu !== null) {
        closeMenu();
        return;
      }
      if (!$('#confirmModal').hidden) {
        cancelPending();
        return;
      }
    }
    if (!$('#home').hidden) return;

    if (e.key === 'Enter' && selTransform && !state.drawing) {
      e.preventDefault();
      commitSelTransform();
      return;
    }

    if (e.key === 'F11') {
      e.preventDefault();
      toggleFullscreen();
      return;
    }
    if (mod && e.key === 'Tab') {
      e.preventDefault();
      cycleTab(e.shiftKey ? -1 : 1);
      return;
    }
    if (mod && key === 'n') {
      e.preventDefault();
      openNewDocDialog();
      return;
    }
    if (mod && key === 'o') {
      e.preventDefault();
      openDialog();
      return;
    }
    if (mod && key === 'w') {
      e.preventDefault();
      closeTab(activeDocId);
      return;
    }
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
      saveProject(e.shiftKey);
      return;
    }
    if (mod && key === 'e') {
      e.preventDefault();
      exportPNG();
      return;
    }
    if (mod && key === 'a' && !typing) {
      e.preventDefault();
      selectAll();
      return;
    }
    if (mod && key === 'd' && !typing) {
      e.preventDefault();
      clearSelection();
      return;
    }
    if (mod && (key === '=' || key === '+')) {
      e.preventDefault();
      zoomCenter(1.25);
      return;
    }
    if (mod && key === '-') {
      e.preventDefault();
      zoomCenter(1 / 1.25);
      return;
    }
    if (mod && key === '0') {
      e.preventDefault();
      resetView();
      return;
    }
    // Taille du pinceau : crochets [ ], plus + / - (clavier ou raccourcis de tablette).
    // Reconnu par le code de la touche (e.code) pour marcher sur tout clavier.
    if (!typing || !t || t.id !== 'textInput') {
      const inText = t && t.id === 'textInput';
      if (!inText && !e.altKey) {
        const small = e.code === 'BracketLeft' || key === '[' || key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract';
        const big = e.code === 'BracketRight' || key === ']' || key === '+' || key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd';
        if (small) {
          e.preventDefault();
          setSize(state.size - (state.size > 20 ? 4 : 1));
          showSizeHud();
          return;
        }
        if (big) {
          e.preventDefault();
          setSize(state.size + (state.size >= 20 ? 4 : 1));
          showSizeHud();
          return;
        }
      }
    }

    if (typing || mod || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!spaceDown) {
        spaceDown = true;
        document.body.classList.add('space-pan');
        showPanCursor();
      }
      return;
    }

    if (e.key === 'Delete') {
      clearActiveLayer();
      return;
    }

    for (const [id, cfg] of Object.entries(GROUPS)) {
      if (cfg.key && cfg.key === key) {
        selectGroup(id);
        return;
      }
    }
  }

  /* ============================================================
     Liaisons
     ============================================================ */
  function bindUI() {

    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);
    $('#clearBtn').addEventListener('click', clearActiveLayer);
    $('#exportBtn').addEventListener('click', exportPNG);
    $('#fullBtn').addEventListener('click', toggleFullscreen);
    $('#panelToggle').addEventListener('click', () => $('#app').classList.toggle('panel-open'));

    // Boutique de pinceaux
    const shopBtn = $('#shopBtn');
    if (shopBtn) shopBtn.addEventListener('click', openShop);
    const shopClose = $('#shopClose');
    if (shopClose) shopClose.addEventListener('click', closeShop);
    const shopX = $('#shopX');
    if (shopX) shopX.addEventListener('click', closeShop);
    const shopModal = $('#shopModal');
    if (shopModal) {
      shopModal.addEventListener('pointerdown', (e) => {
        if (e.target === shopModal) closeShop();
      });
    }
    const shopPage = $('#shopPage');
    if (shopPage) {
      shopPage.addEventListener('click', () => {
        openExternalUrl(BRUSH_PAGE_URL);
      });
    }
    const packInput = $('#packFileInput');
    const shopImport = $('#shopImport');
    if (shopImport && packInput) {
      shopImport.addEventListener('click', () => {
        packInput.value = '';
        packInput.click();
      });
      packInput.addEventListener('change', () => {
        if (packInput.files && packInput.files[0]) importPackFile(packInput.files[0]);
      });
    }

    const bindSel = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener('click', fn);
    };
    bindSel('#selMove', () => enterSelTransform('move'));
    bindSel('#selResize', () => enterSelTransform('resize'));
    bindSel('#selDelete', deleteSelectionContent);
    bindSel('#selClear', clearSelection);
    bindSel('#selOk', commitSelTransform);
    bindSel('#selCancel', cancelSelTransform);

    const second = $('#secondaryColor');
    if (second) second.addEventListener('click', swapColors);
    const sel = $('#paletteSelect');
    if (sel) {
      sel.addEventListener('change', () => {
        activePaletteName = sel.value;
        renderSwatches();
        syncColorUI();
        saveSettings();
      });
    }
    const pAdd = $('#paletteAdd');
    if (pAdd) pAdd.addEventListener('click', addPaletteColor);
    const pRem = $('#paletteRemove');
    if (pRem) pRem.addEventListener('click', removePaletteColor);
    const bindHsv = (id, apply) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        apply(Number(el.value));
        applyHsv();
      });
    };
    bindHsv('#hueRange', (v) => { hsv.h = v; });
    bindHsv('#satRange', (v) => { hsv.s = v / 100; });
    bindHsv('#valRange', (v) => { hsv.v = v / 100; });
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
      setModified(true);
      $('#layerOpacityVal').textContent = lop.value + ' %';
      setSliderFill(lop);
      render();
    });
    const bsel = $('#blendSelect');
    if (bsel) bsel.addEventListener('change', () => {
      const layer = activeLayer();
      if (!layer) return;
      layer.blend = BLEND_OPS[bsel.value] ? bsel.value : 'normal';
      setModified(true);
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
    // Curseur main du déplacement : suit la souris sur toute la zone de toile.
    stage.addEventListener('pointermove', trackPanCursor);
    stage.addEventListener('pointerleave', () => {
      if (!panStart) hidePanCursor();
    });

    // Toile : accueil, enregistrer, ouvrir, zoom
    $('#homeBtn').addEventListener('click', requestHome);
    $('#saveBtn').addEventListener('click', () => saveProject(false));
    $('#openBtn').addEventListener('click', openDialog);
    $('#zoomBtn').addEventListener('click', resetView);
    $('#newBtn').addEventListener('click', openNewDocDialog);

    // Fenêtre Nouveau document
    $('#newDocCreate').addEventListener('click', createDocFromDialog);
    $('#newDocCancel').addEventListener('click', closeNewDocDialog);
    $('#newDocX').addEventListener('click', closeNewDocDialog);
    $('#newDocLand').addEventListener('click', () => setNewDocOrientation(true));
    $('#newDocPort').addEventListener('click', () => setNewDocOrientation(false));
    for (const id of ['newDocW', 'newDocH']) {
      const el = $('#' + id);
      el.addEventListener('input', () => {
        newDocPreset = -1;
        $('#newDocHint').textContent = 'Taille en pixels (64 à 8192).';
        $('#newDocHint').classList.remove('bad');
        renderNewDocPresets();
        updateOrientButtons();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          createDocFromDialog();
        }
      });
    }
    $('#newDocName').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        createDocFromDialog();
      }
    });
    $('#newDocModal').addEventListener('mousedown', (e) => {
      if (e.target === $('#newDocModal')) closeNewDocDialog();
    });
    $('#openHomeBtn').addEventListener('click', openDialog);

    // Fenêtre texte
    $('#textAdd').addEventListener('click', addTextFromDialog);
    $('#textCancel').addEventListener('click', closeTextDialog);
    $('#textInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addTextFromDialog();
      } else if (e.key === 'Escape') {
        closeTextDialog();
      }
    });
    document.addEventListener('click', () => closeMenu());
    $('#confirmSave').addEventListener('click', () => {
      const wasUpdate = modalMode === 'update';
      const upd = pendingUpdate;
      const act = pendingAction;
      saveProject(false).then((ok) => {
        if (!ok) {
          if (wasUpdate) closeConfirm();
          else cancelPending();
          return;
        }
        closeConfirm();
        if (wasUpdate) {
          if (upd) upd();
        } else if (act) {
          act();
        }
      });
    });
    $('#confirmDiscard').addEventListener('click', runPending);
    $('#confirmCancel').addEventListener('click', cancelPending);
    $('#fileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      file.arrayBuffer()
        .then((buf) => loadBytes(buf, null, file.name))
        .catch((err) => toast('Ouverture impossible : ' + err));
    });
    $('#importInput').addEventListener('change', async (e) => {
      const list = Array.from(e.target.files || []);
      e.target.value = '';
      if (!list.length) return;
      const files = [];
      for (const f of list) {
        try {
          files.push({ name: f.name, buffer: await f.arrayBuffer() });
        } catch (_) {
          toast('Import impossible : ' + f.name + ' — lecture impossible');
        }
      }
      await importFiles(files);
    });

    // Empêche le zoom de la page (WebView2) : seul le canevas zoome.
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    }, { capture: true, passive: false });
    window.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
    }, { capture: true });

    // Si la page a quand même zoomé (raccourci du système), on la remet à 100 %.
    const baseDpr = window.devicePixelRatio || 1;
    if (tauriInvoke()) {
      setInterval(() => {
        if (Math.abs((window.devicePixelRatio || 1) - baseDpr) > 0.01) {
          tauriInvoke()('reset_zoom').catch(() => {});
        }
      }, 200);
    }

    // Zoom de la toile : Ctrl + molette (autour du pointeur)
    stage.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      spaceDown = false;
      document.body.classList.remove('space-pan');
      hidePanCursor();
    });
    window.addEventListener('resize', fitPaper);

    if (!tauriInvoke()) {
      window.addEventListener('beforeunload', (e) => {
        if (docs.some((d) => d.project.modified)) {
          e.preventDefault();
          e.returnValue = '';
        }
      });
    }
  }

  /* ============================================================
     Démarrage
     ============================================================ */
  function setupTitlebar() {
    const bar = $('#titlebar');
    if (!bar) return;
    const invoke = tauriInvoke();
    if (!invoke) {
      bar.classList.add('no-controls');
      return;
    }
    let maxTimer = null;
    const refresh = () => {
      invoke('win_is_maximized')
        .then((m) => {
          const btn = $('#winMax');
          if (!btn) return;
          btn.classList.toggle('is-max', !!m);
          btn.title = m ? 'Restaurer' : 'Agrandir';
          btn.setAttribute('aria-label', btn.title);
        })
        .catch(() => {});
    };
    $('#winMin').addEventListener('click', () => invoke('win_minimize'));
    $('#winMax').addEventListener('click', () => {
      invoke('win_toggle_maximize')
        .then(() => setTimeout(refresh, 80))
        .catch(() => {});
    });
    $('#winClose').addEventListener('click', () => invoke('win_close'));
    window.addEventListener('resize', () => {
      clearTimeout(maxTimer);
      maxTimer = setTimeout(refresh, 120);
    });
    refresh();
  }

  function populateBlendSelect() {
    const sel = $('#blendSelect');
    if (!sel) return;
    sel.innerHTML = '';
    for (const [id, label] of BLEND_MODES) {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = label;
      sel.appendChild(o);
    }
  }

  function init() {
    loadPacks();
    loadSettings();
    renderRail();
    populateBlendSelect();
    updateSelBar();
    placeColorDock();
    const dockMq = window.matchMedia('(max-width: 680px)');
    if (dockMq.addEventListener) dockMq.addEventListener('change', placeColorDock);
    else if (dockMq.addListener) dockMq.addListener(placeColorDock);

    syncHsvFromColor();
    setupWheel();
    renderPaletteSelect();
    renderSwatches();
    renderRecent();

    syncControls();
    bindUI();
    setupTitlebar();
    setupFileDrop();
    renderMenubar();
    loadRecentFiles();
    renderHomeRecent();

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(fitPaper).observe(stage);
    }

    render();
    updateHistoryButtons();
    showHome();
  }

  init();
})();
