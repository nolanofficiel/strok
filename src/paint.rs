//! Moteur de dessin : calques, pinceaux, historique et composition de l'image.
//! Tout est en pixels RGBA (alpha droit), 1920 x 1200.

pub const DOC_W: usize = 1920;
pub const DOC_H: usize = 1200;
pub const HISTORY_LIMIT: usize = 16;
pub const MAX_LAYERS: usize = 8;

pub const PALETTE: [[u8; 3]; 12] = [
    [0x11, 0x18, 0x27],
    [0xff, 0xff, 0xff],
    [0xef, 0x44, 0x44],
    [0xf9, 0x73, 0x16],
    [0xf5, 0x9e, 0x0b],
    [0x22, 0xc5, 0x5e],
    [0x14, 0xb8, 0xa6],
    [0x3b, 0x82, 0xf6],
    [0x63, 0x66, 0xf1],
    [0xa8, 0x55, 0xf7],
    [0xec, 0x48, 0x99],
    [0x78, 0x35, 0x0f],
];

pub const PIXELS: usize = DOC_W * DOC_H * 4;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Tool {
    Pen,
    Pencil,
    Marker,
    Airbrush,
    Eraser,
    Picker,
}

impl Tool {
    pub const ALL: [Tool; 6] = [
        Tool::Pen,
        Tool::Pencil,
        Tool::Marker,
        Tool::Airbrush,
        Tool::Eraser,
        Tool::Picker,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Tool::Pen => "Stylo",
            Tool::Pencil => "Crayon",
            Tool::Marker => "Marqueur",
            Tool::Airbrush => "Aéro.",
            Tool::Eraser => "Gomme",
            Tool::Picker => "Pipette",
        }
    }
}

fn spacing_factor(tool: Tool) -> f32 {
    match tool {
        Tool::Pen => 0.16,
        Tool::Pencil => 0.22,
        Tool::Marker => 0.05,
        Tool::Airbrush => 0.10,
        Tool::Eraser => 0.14,
        Tool::Picker => 0.2,
    }
}

fn size_pressure(tool: Tool) -> (f32, f32) {
    match tool {
        Tool::Pen => (0.16, 1.0),
        Tool::Pencil => (0.5, 1.0),
        Tool::Marker => (0.85, 1.0),
        Tool::Airbrush => (0.9, 1.0),
        Tool::Eraser => (0.35, 1.0),
        Tool::Picker => (1.0, 1.0),
    }
}

/// Mélange un pixel de couleur + alpha dans un tampon RGBA (alpha droit).
#[inline]
fn blend_px(buf: &mut [u8], idx: usize, rgb: [u8; 3], a: f32) {
    if a <= 0.0 {
        return;
    }
    let a = a.min(1.0);
    let da = buf[idx + 3] as f32 / 255.0;
    let oa = a + da * (1.0 - a);
    if oa <= 0.0001 {
        buf[idx + 3] = 0;
        return;
    }
    let inv = 1.0 / oa;
    let k = da * (1.0 - a);
    for c in 0..3 {
        let v = (rgb[c] as f32 * a + buf[idx + c] as f32 * k) * inv;
        buf[idx + c] = v.round().clamp(0.0, 255.0) as u8;
    }
    buf[idx + 3] = (oa * 255.0).round().clamp(0.0, 255.0) as u8;
}

/// Mélange un tampon RGBA source sur un tampon RGBA destination.
pub fn blend_over_buffers(dst: &mut [u8], src: &[u8], alpha: f32) {
    for (d, s) in dst.chunks_exact_mut(4).zip(src.chunks_exact(4)) {
        let sa = s[3] as f32 / 255.0 * alpha;
        if sa <= 0.0 {
            continue;
        }
        let da = d[3] as f32 / 255.0;
        let oa = sa + da * (1.0 - sa);
        let inv = 1.0 / oa;
        let k = da * (1.0 - sa);
        for c in 0..3 {
            let v = (s[c] as f32 * sa + d[c] as f32 * k) * inv;
            d[c] = v.round().clamp(0.0, 255.0) as u8;
        }
        d[3] = (oa * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

fn stamp_disc(buf: &mut [u8], cx: f32, cy: f32, radius: f32, rgb: [u8; 3], soft: f32, flow: f32) {
    let r = radius.max(0.35);
    let x0 = ((cx - r - 1.0).floor() as i32).max(0);
    let x1 = ((cx + r + 1.0).ceil() as i32).min(DOC_W as i32 - 1);
    let y0 = ((cy - r - 1.0).floor() as i32).max(0);
    let y1 = ((cy + r + 1.0).ceil() as i32).min(DOC_H as i32 - 1);
    if x0 > x1 || y0 > y1 {
        return;
    }
    let inner = r * (1.0 - soft).max(0.0);
    let band = (r - inner).max(0.001);
    for py in y0..=y1 {
        let dy = py as f32 + 0.5 - cy;
        let row = py as usize * DOC_W;
        for px in x0..=x1 {
            let dx = px as f32 + 0.5 - cx;
            let d = (dx * dx + dy * dy).sqrt();
            let edge = (r + 0.5 - d).clamp(0.0, 1.0);
            if edge <= 0.0 {
                continue;
            }
            let cov = if soft > 0.0 {
                edge.min(((r - d) / band).clamp(0.0, 1.0))
            } else {
                edge
            };
            blend_px(buf, (row + px as usize) * 4, rgb, cov * flow);
        }
    }
}

fn stamp_nib(buf: &mut [u8], cx: f32, cy: f32, radius: f32, angle: f32, rgb: [u8; 3], flow: f32) {
    let a = (radius * 1.12).max(0.6);
    let b = (radius * 0.42).max(0.5);
    let bound = a.max(b) + 1.0;
    let x0 = ((cx - bound).floor() as i32).max(0);
    let x1 = ((cx + bound).ceil() as i32).min(DOC_W as i32 - 1);
    let y0 = ((cy - bound).floor() as i32).max(0);
    let y1 = ((cy + bound).ceil() as i32).min(DOC_H as i32 - 1);
    if x0 > x1 || y0 > y1 {
        return;
    }
    let cos = angle.cos();
    let sin = angle.sin();
    let scale = a.min(b);
    for py in y0..=y1 {
        let dy = py as f32 + 0.5 - cy;
        let row = py as usize * DOC_W;
        for px in x0..=x1 {
            let dx = px as f32 + 0.5 - cx;
            let u = dx * cos + dy * sin;
            let v = -dx * sin + dy * cos;
            let e = ((u / a) * (u / a) + (v / b) * (v / b)).sqrt();
            let cov = ((1.0 - e) * scale + 0.5).clamp(0.0, 1.0);
            if cov > 0.0 {
                blend_px(buf, (row + px as usize) * 4, rgb, cov * flow);
            }
        }
    }
}

/// État d'un trait en cours de dessin.
pub struct StrokeState {
    pub tool: Tool,
    pub color: [u8; 3],
    pub size: f32,
    pub erase: bool,
    pub sx: f32,
    pub sy: f32,
    pub sp: f32,
    pub px: f32,
    pub py: f32,
    pub pp: f32,
    pub acc: f32,
    rng: u32,
}

impl StrokeState {
    pub fn new(tool: Tool, color: [u8; 3], size: f32, x: f32, y: f32, p: f32) -> Self {
        let mut seed = (x.to_bits() ^ y.to_bits() ^ 0x9E37_79B9) | 1;
        seed ^= seed.wrapping_mul(0x85EB_CA6B);
        StrokeState {
            tool,
            color,
            size,
            erase: tool == Tool::Eraser,
            sx: x,
            sy: y,
            sp: p,
            px: x,
            py: y,
            pp: p,
            acc: 0.0,
            rng: seed,
        }
    }

    fn rand(&mut self) -> f32 {
        let mut x = self.rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng = x;
        (x as f32) / (u32::MAX as f32)
    }

    fn stamp(&mut self, buf: &mut [u8], x: f32, y: f32, p: f32) {
        let (lo, hi) = size_pressure(self.tool);
        let f = lo + (hi - lo) * p;
        let radius = (self.size * 0.5 * f).max(0.35);
        let rgb = if self.erase { [0, 0, 0] } else { self.color };

        match self.tool {
            Tool::Pen => stamp_disc(buf, x, y, radius, rgb, 0.0, 1.0),
            Tool::Eraser => stamp_disc(buf, x, y, radius, rgb, 0.3, 1.0),
            Tool::Pencil => {
                let dots = ((radius * 1.6) as i32).max(3);
                let base_r = (radius * 0.075).max(0.45);
                for _ in 0..dots {
                    let a = self.rand() * std::f32::consts::TAU;
                    let d = self.rand().sqrt() * radius;
                    let dr = base_r * (0.45 + self.rand() * 0.9);
                    let al = (0.24 * (0.55 + self.rand() * 0.6)).min(1.0);
                    stamp_disc(buf, x + a.cos() * d, y + a.sin() * d, dr, rgb, 0.0, al);
                }
            }
            Tool::Marker => {
                let angle = -std::f32::consts::FRAC_PI_4;
                stamp_nib(buf, x, y, radius, angle, rgb, 0.6);
            }
            Tool::Airbrush => {
                let spread = radius * 1.15;
                let rr = (radius * 0.45).max(1.0);
                for _ in 0..5 {
                    let a = self.rand() * std::f32::consts::TAU;
                    let d = self.rand().sqrt() * spread;
                    stamp_disc(buf, x + a.cos() * d, y + a.sin() * d, rr, rgb, 1.0, 0.03);
                }
            }
            Tool::Picker => {}
        }
    }

    /// Premier point du trait.
    pub fn begin(&mut self, buf: &mut [u8]) {
        self.stamp(buf, self.px, self.py, self.pp);
    }

    /// Ajoute un point. `smooth = true` lisse le trajet, `false` termine la ligne.
    pub fn extend(&mut self, buf: &mut [u8], tx: f32, ty: f32, p: f32, smoothing: f32, smooth: bool) {
        let (mut nx, mut ny, mut np) = (tx, ty, p);
        if smooth {
            let a = 1.0 - smoothing * 0.9;
            self.sx += (tx - self.sx) * a;
            self.sy += (ty - self.sy) * a;
            self.sp += (p - self.sp) * a;
            nx = self.sx;
            ny = self.sy;
            np = self.sp;
        } else {
            self.sx = nx;
            self.sy = ny;
            self.sp = np;
        }

        let dx = nx - self.px;
        let dy = ny - self.py;
        let dist = (dx * dx + dy * dy).sqrt();
        if dist > 0.0001 {
            let spacing = (self.size * spacing_factor(self.tool) * 0.5).max(0.6);
            let mut pos = spacing - self.acc;
            if pos > dist {
                self.acc += dist;
            } else {
                while pos <= dist {
                    let f = pos / dist;
                    self.stamp(
                        buf,
                        self.px + dx * f,
                        self.py + dy * f,
                        self.pp + (np - self.pp) * f,
                    );
                    pos += spacing;
                }
                self.acc = dist - (pos - spacing);
                if self.acc >= spacing || self.acc < 0.0 {
                    self.acc = 0.0;
                }
            }
        }
        self.px = nx;
        self.py = ny;
        self.pp = np;
    }
}

/* ============================================================
   Calques et document
   ============================================================ */

#[derive(Clone)]
pub struct Layer {
    pub id: u64,
    pub name: String,
    pub px: Vec<u8>,
    pub visible: bool,
    pub opacity: f32,
}

enum HistoryEntry {
    Pixels {
        layer_id: u64,
        after: Option<Vec<u8>>,
    },
    LayerAdd {
        layer: Layer,
        index: usize,
    },
    LayerRemove {
        layer: Layer,
        index: usize,
    },
}

pub struct LiveStroke<'a> {
    pub layer: usize,
    pub buf: &'a [u8],
    pub erase: bool,
    pub opacity: f32,
}

pub struct Doc {
    pub layers: Vec<Layer>,
    pub active: usize,
    next_id: u64,
    history: Vec<HistoryEntry>,
    redo: Vec<HistoryEntry>,
}

impl Doc {
    pub fn new() -> Self {
        let mut doc = Doc {
            layers: Vec::new(),
            active: 0,
            next_id: 2,
            history: Vec::new(),
            redo: Vec::new(),
        };
        doc.layers.push(Layer {
            id: 1,
            name: "Calque 1".to_string(),
            px: vec![0u8; PIXELS],
            visible: true,
            opacity: 1.0,
        });
        doc
    }

    /// Reconstruit un document depuis des calques chargés (fichier .xpen).
    pub fn from_layers(layers: Vec<Layer>, active: usize, next_id: u64) -> Self {
        Doc {
            layers,
            active,
            next_id,
            history: Vec::new(),
            redo: Vec::new(),
        }
    }

    fn push_history(&mut self, entry: HistoryEntry) {
        self.redo.clear();
        self.history.push(entry);
        if self.history.len() > HISTORY_LIMIT {
            self.history.remove(0);
        }
    }

    pub fn can_undo(&self) -> bool {
        !self.history.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    pub fn active_layer_id(&self) -> u64 {
        self.layers[self.active].id
    }

    pub fn add_layer(&mut self) {
        if self.layers.len() >= MAX_LAYERS {
            return;
        }
        let mut n = 1;
        let name = loop {
            let cand = format!("Calque {}", n);
            if !self.layers.iter().any(|l| l.name == cand) {
                break cand;
            }
            n += 1;
        };
        let id = self.next_id;
        self.next_id += 1;
        let layer = Layer {
            id,
            name,
            px: vec![0u8; PIXELS],
            visible: true,
            opacity: 1.0,
        };
        let index = (self.active + 1).min(self.layers.len());
        self.layers.insert(index, layer.clone());
        self.active = index;
        self.push_history(HistoryEntry::LayerAdd { layer, index });
    }

    pub fn delete_active_layer(&mut self) {
        if self.layers.len() <= 1 {
            return;
        }
        let index = self.active;
        let layer = self.layers.remove(index);
        self.active = index.min(self.layers.len() - 1);
        self.push_history(HistoryEntry::LayerRemove { layer, index });
    }

    pub fn clear_active_layer(&mut self) {
        let id = self.active_layer_id();
        self.layers[self.active].px.fill(0);
        self.push_history(HistoryEntry::Pixels {
            layer_id: id,
            after: None,
        });
    }

    pub fn commit_stroke(&mut self, layer_idx: usize, stroke: &[u8], erase: bool, opacity: f32) {
        let layer = &mut self.layers[layer_idx];
        if erase {
            for (d, s) in layer.px.chunks_exact_mut(4).zip(stroke.chunks_exact(4)) {
                let sa = s[3] as f32 / 255.0 * opacity;
                if sa > 0.0 {
                    let a = d[3] as f32 * (1.0 - sa);
                    d[3] = a.round().clamp(0.0, 255.0) as u8;
                }
            }
        } else {
            blend_over_buffers(&mut layer.px, stroke, opacity);
        }
        let id = layer.id;
        let after = Some(layer.px.clone());
        self.push_history(HistoryEntry::Pixels {
            layer_id: id,
            after,
        });
    }

    pub fn undo(&mut self) -> bool {
        let Some(entry) = self.history.pop() else {
            return false;
        };
        match &entry {
            HistoryEntry::Pixels { layer_id, .. } => {
                let id = *layer_id;
                let mut snap: Option<Option<Vec<u8>>> = None;
                for e in self.history.iter().rev() {
                    if let HistoryEntry::Pixels { layer_id: lid, after } = e {
                        if *lid == id {
                            snap = Some(after.clone());
                            break;
                        }
                    }
                }
                if let Some(idx) = self.layers.iter().position(|l| l.id == id) {
                    match snap {
                        Some(Some(px)) => self.layers[idx].px = px,
                        _ => self.layers[idx].px.fill(0),
                    }
                }
            }
            HistoryEntry::LayerAdd { layer, .. } => {
                if let Some(i) = self.layers.iter().position(|l| l.id == layer.id) {
                    self.layers.remove(i);
                    self.active = self.active.min(self.layers.len().saturating_sub(1));
                }
            }
            HistoryEntry::LayerRemove { layer, index } => {
                let idx = (*index).min(self.layers.len());
                self.layers.insert(idx, layer.clone());
                self.active = idx;
            }
        }
        self.redo.push(entry);
        true
    }

    pub fn redo(&mut self) -> bool {
        let Some(entry) = self.redo.pop() else {
            return false;
        };
        match &entry {
            HistoryEntry::Pixels { layer_id, after } => {
                if let Some(idx) = self.layers.iter().position(|l| l.id == *layer_id) {
                    match after {
                        Some(px) => self.layers[idx].px = px.clone(),
                        None => self.layers[idx].px.fill(0),
                    }
                }
            }
            HistoryEntry::LayerAdd { layer, index } => {
                let idx = (*index).min(self.layers.len());
                self.layers.insert(idx, layer.clone());
                self.active = idx;
            }
            HistoryEntry::LayerRemove { layer, .. } => {
                if let Some(i) = self.layers.iter().position(|l| l.id == layer.id) {
                    self.layers.remove(i);
                    self.active = self.active.min(self.layers.len().saturating_sub(1));
                }
            }
        }
        self.history.push(entry);
        true
    }

    /// Compose tous les calques visibles sur fond blanc dans `out` (RGBA opaque).
    pub fn composite(&self, out: &mut [u8], live: Option<LiveStroke>, scratch: &mut Vec<u8>) {
        for px in out.chunks_exact_mut(4) {
            px[0] = 255;
            px[1] = 255;
            px[2] = 255;
            px[3] = 255;
        }
        for (i, layer) in self.layers.iter().enumerate() {
            if !layer.visible {
                continue;
            }
            let is_live = live.as_ref().map(|l| l.layer == i).unwrap_or(false);
            match (is_live, &live) {
                (true, Some(l)) if l.erase => {
                    scratch.clear();
                    scratch.extend_from_slice(&layer.px);
                    for (d, s) in scratch.chunks_exact_mut(4).zip(l.buf.chunks_exact(4)) {
                        let sa = s[3] as f32 / 255.0 * l.opacity;
                        if sa > 0.0 {
                            let a = d[3] as f32 * (1.0 - sa);
                            d[3] = a.round().clamp(0.0, 255.0) as u8;
                        }
                    }
                    blend_over_buffers(out, scratch, layer.opacity);
                }
                (true, Some(l)) => {
                    blend_over_buffers(out, &layer.px, layer.opacity);
                    blend_over_buffers(out, l.buf, layer.opacity * l.opacity);
                }
                _ => blend_over_buffers(out, &layer.px, layer.opacity),
            }
        }
    }
}
