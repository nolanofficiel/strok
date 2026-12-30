// XPen Studio — application de dessin native en Rust (egui / eframe).
// Tout est dans le binaire : pas de serveur, pas de page web, pas de JavaScript.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod paint;
mod project;
mod updater;
mod wintab;

use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::time::{Duration, Instant};

use eframe::egui;
use egui::{Color32, Pos2, Rect, Rounding, Stroke, Vec2};

use paint::{Doc, LiveStroke, StrokeState, Tool, DOC_H, DOC_W, PALETTE, PIXELS};

const TOP_H: f32 = 54.0;
const LEFT_W: f32 = 74.0;
const RIGHT_W: f32 = 272.0;

fn col_panel() -> Color32 {
    Color32::from_rgb(19, 23, 34)
}
fn col_bg() -> Color32 {
    Color32::from_rgb(13, 16, 23)
}
fn col_widget() -> Color32 {
    Color32::from_rgb(26, 32, 48)
}
fn col_accent() -> Color32 {
    Color32::from_rgb(109, 124, 255)
}
fn col_muted() -> Color32 {
    Color32::from_rgb(138, 148, 168)
}
fn col_white() -> Color32 {
    Color32::from_rgb(240, 243, 250)
}

fn hex_of(c: [u8; 3]) -> String {
    format!("#{:02X}{:02X}{:02X}", c[0], c[1], c[2])
}

fn parse_hex(s: &str) -> Option<[u8; 3]> {
    let t = s.trim().trim_start_matches('#');
    let full = match t.len() {
        3 => t.chars().flat_map(|c| [c, c]).collect::<String>(),
        6 => t.to_string(),
        _ => return None,
    };
    if !full.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let r = u8::from_str_radix(&full[0..2], 16).ok()?;
    let g = u8::from_str_radix(&full[2..4], 16).ok()?;
    let b = u8::from_str_radix(&full[4..6], 16).ok()?;
    Some([r, g, b])
}

enum UpdateEvent {
    Checked(Result<Option<updater::UpdateInfo>, String>),
    Progress(u64, u64),
    Failed(String),
}

enum UpdateState {
    Idle,
    Checking,
    UpToDate(Instant),
    Available(updater::UpdateInfo),
    Downloading(u64, u64),
    Error(String),
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Screen {
    Home,
    Editor,
}

enum PendingAction {
    Home,
    New,
    Open(PathBuf),
}

struct XPenApp {
    doc: Doc,
    view_buf: Vec<u8>,
    scratch: Vec<u8>,
    view_tex: Option<egui::TextureHandle>,
    stroke_buf: Vec<u8>,
    stroke: Option<StrokeState>,
    stroke_layer: usize,

    tool: Tool,
    color: [u8; 3],
    hex_buf: String,
    recent: Vec<[u8; 3]>,
    size: f32,
    opacity_pct: f32,
    smoothing_pct: f32,
    pressure_on: bool,

    wintab: wintab::Wintab,
    last_contact: Instant,
    live_pressure: f32,

    canvas_rect: Rect,
    base_rect: Rect,
    stage_rect: Rect,
    zoom: f32,
    pan: Vec2,
    panning: bool,
    last_pan_pos: Pos2,
    dirty: bool,
    layers_dirty: bool,
    layer_tex: HashMap<u64, egui::TextureHandle>,

    toast: Option<(String, Instant)>,
    is_fullscreen: bool,

    update_state: UpdateState,
    update_tx: Sender<UpdateEvent>,
    update_rx: Receiver<UpdateEvent>,
    update_busy: bool,
    update_manual: bool,
    auto_checked: bool,
    started: Instant,

    screen: Screen,
    current_file: Option<PathBuf>,
    modified: bool,
    recent_files: Vec<String>,
    pending: Option<PendingAction>,
    window_title: String,
}

impl XPenApp {
    fn new(cc: &eframe::CreationContext<'_>) -> Self {
        let mut style = (*cc.egui_ctx.style()).clone();
        style.visuals = egui::Visuals::dark();
        style.visuals.panel_fill = col_panel();
        style.visuals.window_fill = col_panel();
        style.visuals.extreme_bg_color = Color32::from_rgb(15, 19, 28);
        style.visuals.widgets.inactive.bg_fill = col_widget();
        style.visuals.widgets.inactive.weak_bg_fill = col_widget();
        style.visuals.widgets.hovered.bg_fill = Color32::from_rgb(36, 44, 64);
        style.visuals.widgets.hovered.weak_bg_fill = Color32::from_rgb(36, 44, 64);
        style.visuals.widgets.active.bg_fill = col_accent();
        style.visuals.widgets.active.weak_bg_fill = col_accent();
        style.visuals.selection.bg_fill = Color32::from_rgb(88, 102, 220);
        style.visuals.selection.stroke = Stroke::new(1.0, col_white());
        style.spacing.item_spacing = egui::vec2(8.0, 8.0);
        style.spacing.button_padding = egui::vec2(10.0, 6.0);
        style.spacing.slider_width = 140.0;
        cc.egui_ctx.set_style(style);

        let (tx, rx) = channel();

        XPenApp {
            doc: Doc::new(),
            view_buf: vec![0u8; PIXELS],
            scratch: Vec::with_capacity(PIXELS),
            view_tex: None,
            stroke_buf: vec![0u8; PIXELS],
            stroke: None,
            stroke_layer: 0,
            tool: Tool::Pen,
            color: [0x1f, 0x29, 0x37],
            hex_buf: "#1F2937".to_string(),
            recent: Vec::new(),
            size: 16.0,
            opacity_pct: 100.0,
            smoothing_pct: 30.0,
            pressure_on: true,
            wintab: wintab::Wintab::new(),
            last_contact: Instant::now() - Duration::from_secs(5),
            live_pressure: 0.0,
            canvas_rect: Rect::NOTHING,
            base_rect: Rect::NOTHING,
            stage_rect: Rect::NOTHING,
            zoom: 1.0,
            pan: Vec2::ZERO,
            panning: false,
            last_pan_pos: Pos2::ZERO,
            dirty: true,
            layers_dirty: true,
            layer_tex: HashMap::new(),
            toast: None,
            is_fullscreen: false,
            update_state: UpdateState::Idle,
            update_tx: tx,
            update_rx: rx,
            update_busy: false,
            update_manual: false,
            auto_checked: false,
            started: Instant::now(),
            screen: Screen::Home,
            current_file: None,
            modified: false,
            recent_files: load_recent(),
            pending: None,
            window_title: String::new(),
        }
    }

    /* ---------- helpers ---------- */

    fn toast(&mut self, msg: impl Into<String>) {
        self.toast = Some((msg.into(), Instant::now()));
    }

    fn set_tool(&mut self, tool: Tool) {
        if self.stroke.is_none() {
            self.tool = tool;
        }
    }

    fn current_pressure(&self) -> f32 {
        if !self.pressure_on {
            return 1.0;
        }
        if self.wintab.available && self.last_contact.elapsed() < Duration::from_millis(250) {
            self.live_pressure.max(0.02).min(1.0)
        } else {
            1.0
        }
    }

    fn push_recent(&mut self, c: [u8; 3]) {
        if self.recent.first() == Some(&c) {
            return;
        }
        self.recent.retain(|x| *x != c);
        self.recent.insert(0, c);
        self.recent.truncate(8);
    }

    fn compute_canvas_rect(&mut self, ctx: &egui::Context) -> Rect {
        let screen = ctx.screen_rect();
        let left = screen.left() + LEFT_W;
        let right = (screen.right() - RIGHT_W).max(left + 100.0);
        let top = screen.top() + TOP_H;
        let stage = Rect::from_min_max(Pos2::new(left, top), Pos2::new(right, screen.bottom()));
        let pad = 22.0;
        let aw = (stage.width() - pad * 2.0).max(80.0);
        let ah = (stage.height() - pad * 2.0).max(60.0);
        let scale = (aw / DOC_W as f32).min(ah / DOC_H as f32);
        let base = Rect::from_center_size(
            stage.center(),
            Vec2::new(DOC_W as f32 * scale, DOC_H as f32 * scale),
        );
        self.stage_rect = stage;
        self.base_rect = base;
        let rect = paper_rect_for(base, self.zoom, self.pan, stage);
        self.pan = rect.center() - base.center();
        rect
    }

    /// Zoom autour d'un point de l'écran (le point sous le curseur ne bouge pas).
    fn apply_zoom(&mut self, factor: f32, anchor: Pos2) {
        let new_zoom = (self.zoom * factor).clamp(0.2, 10.0);
        if (new_zoom - self.zoom).abs() < 0.0005 {
            return;
        }
        let old = self.canvas_rect;
        if old.width() <= 1.0 {
            self.zoom = new_zoom;
            return;
        }
        let u = (anchor.x - old.left()) / old.width();
        let v = (anchor.y - old.top()) / old.height();
        let base = self.base_rect;
        let size = base.size() * new_zoom;
        let center = Pos2::new(
            anchor.x - (u - 0.5) * size.x,
            anchor.y - (v - 0.5) * size.y,
        );
        self.zoom = new_zoom;
        self.pan = center - base.center();
        self.canvas_rect = paper_rect_for(base, self.zoom, self.pan, self.stage_rect);
        self.pan = self.canvas_rect.center() - base.center();
    }

    fn reset_view(&mut self) {
        self.zoom = 1.0;
        self.pan = Vec2::ZERO;
        if self.stage_rect.width() > 1.0 {
            self.canvas_rect = paper_rect_for(self.base_rect, self.zoom, self.pan, self.stage_rect);
        }
    }

    fn to_doc(&self, pos: Pos2) -> (f32, f32) {
        let r = self.canvas_rect;
        let u = (pos.x - r.left()) / r.width();
        let v = (pos.y - r.top()) / r.height();
        (u * DOC_W as f32, v * DOC_H as f32)
    }

    /* ---------- dessin ---------- */

    fn begin_stroke(&mut self, pos: Pos2) {
        let (x, y) = self.to_doc(pos);
        let layer = self.doc.active;
        if !self.doc.layers[layer].visible {
            self.doc.layers[layer].visible = true;
        }
        self.stroke_buf.fill(0);
        let p = self.current_pressure();
        let mut st = StrokeState::new(self.tool, self.color, self.size, x, y, p);
        st.begin(&mut self.stroke_buf);
        self.stroke_layer = layer;
        self.stroke = Some(st);
        self.dirty = true;
    }

    fn extend_stroke(&mut self, pos: Pos2, flush: bool) {
        let (x, y) = self.to_doc(pos);
        let p = self.current_pressure();
        let smoothing = self.smoothing_pct / 100.0;
        if let Some(st) = self.stroke.as_mut() {
            st.extend(&mut self.stroke_buf, x, y, p, smoothing, !flush);
        }
        self.dirty = true;
    }

    fn end_stroke(&mut self, ctx: &egui::Context) {
        let Some(st) = self.stroke.take() else {
            return;
        };
        let erase = st.erase;
        self.doc
            .commit_stroke(self.stroke_layer, &self.stroke_buf, erase, self.opacity_pct / 100.0);
        self.stroke_buf.fill(0);
        if !erase {
            self.push_recent(self.color);
        }
        self.modified = true;
        self.layers_dirty = true;
        self.dirty = true;
        ctx.request_repaint();
    }

    fn pick_color(&mut self, pos: Pos2) {
        let r = self.canvas_rect;
        let fx = ((pos.x - r.left()) / r.width()).clamp(0.0, 0.999);
        let fy = ((pos.y - r.top()) / r.height()).clamp(0.0, 0.999);
        let px = (fx * DOC_W as f32) as usize;
        let py = (fy * DOC_H as f32) as usize;
        let i = (py * DOC_W + px) * 4;
        let c = [self.view_buf[i], self.view_buf[i + 1], self.view_buf[i + 2]];
        self.color = c;
        self.hex_buf = hex_of(c);
        self.push_recent(c);
    }

    fn recompose(&mut self, ctx: &egui::Context) {
        {
            let live = self.stroke.as_ref().map(|st| LiveStroke {
                layer: self.stroke_layer,
                buf: &self.stroke_buf,
                erase: st.erase,
                opacity: self.opacity_pct / 100.0,
            });
            self.doc.composite(&mut self.view_buf, live, &mut self.scratch);
        }
        let img = egui::ColorImage::from_rgba_unmultiplied([DOC_W, DOC_H], &self.view_buf);
        if let Some(t) = &mut self.view_tex {
            t.set(img, egui::TextureOptions::LINEAR);
        } else {
            self.view_tex = Some(ctx.load_texture("canvas", img, egui::TextureOptions::LINEAR));
        }
    }

    fn rebuild_layer_textures(&mut self, ctx: &egui::Context) {
        const TW: usize = 72;
        const TH: usize = 45;
        for layer in &self.doc.layers {
            let mut pixels = Vec::with_capacity(TW * TH);
            for ty in 0..TH {
                let sy = ((ty as f32 + 0.5) / TH as f32 * DOC_H as f32) as usize;
                let sy = sy.min(DOC_H - 1);
                for tx in 0..TW {
                    let sx = ((tx as f32 + 0.5) / TW as f32 * DOC_W as f32) as usize;
                    let sx = sx.min(DOC_W - 1);
                    let i = (sy * DOC_W + sx) * 4;
                    let a = layer.px[i + 3] as f32 / 255.0;
                    let r = (layer.px[i] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                    let g = (layer.px[i + 1] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                    let b = (layer.px[i + 2] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                    pixels.push(Color32::from_rgb(r, g, b));
                }
            }
            let img = egui::ColorImage {
                size: [TW, TH],
                pixels,
            };
            match self.layer_tex.get_mut(&layer.id) {
                Some(t) => {
                    t.set(img, egui::TextureOptions::LINEAR);
                }
                None => {
                    let t = ctx.load_texture(format!("layer-{}", layer.id), img, egui::TextureOptions::LINEAR);
                    self.layer_tex.insert(layer.id, t);
                }
            }
        }
        let ids: Vec<u64> = self.doc.layers.iter().map(|l| l.id).collect();
        self.layer_tex.retain(|id, _| ids.contains(id));
    }

    fn do_undo(&mut self) {
        if self.stroke.is_some() {
            return;
        }
        if self.doc.undo() {
            self.modified = true;
            self.layers_dirty = true;
            self.dirty = true;
        }
    }

    fn do_redo(&mut self) {
        if self.stroke.is_some() {
            return;
        }
        if self.doc.redo() {
            self.modified = true;
            self.layers_dirty = true;
            self.dirty = true;
        }
    }

    fn do_clear(&mut self) {
        if self.stroke.is_some() {
            return;
        }
        self.doc.clear_active_layer();
        self.modified = true;
        self.layers_dirty = true;
        self.dirty = true;
    }

    fn export_png(&mut self) {
        let mut out = vec![0u8; PIXELS];
        let mut scratch = Vec::new();
        self.doc.composite(&mut out, None, &mut scratch);

        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".to_string());
        let dir = PathBuf::from(home).join("Pictures").join("XPen Studio");
        if let Err(e) = std::fs::create_dir_all(&dir) {
            self.toast(format!("Dossier impossible : {e}"));
            return;
        }
        let name = format!("dessin-{}.png", chrono::Local::now().format("%Y%m%d-%H%M%S"));
        let path = dir.join(&name);
        match save_png(&path, &out) {
            Ok(()) => self.toast(format!("Image enregistrée : {}", path.display())),
            Err(e) => self.toast(format!("Export impossible : {e}")),
        }
    }

    /* ---------- fichiers et accueil ---------- */

    fn default_dir() -> PathBuf {
        let home = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".to_string());
        let dir = PathBuf::from(home).join("Pictures").join("XPen Studio");
        let _ = fs::create_dir_all(&dir);
        dir
    }

    fn add_recent(&mut self, path: &Path) {
        let s = path.to_string_lossy().to_string();
        self.recent_files.retain(|x| x != &s);
        self.recent_files.insert(0, s);
        self.recent_files.truncate(8);
        save_recent(&self.recent_files);
    }

    fn request_home(&mut self) {
        if self.modified {
            self.pending = Some(PendingAction::Home);
        } else {
            self.go_home();
        }
    }

    fn go_home(&mut self) {
        self.screen = Screen::Home;
        self.recent_files.retain(|p| Path::new(p).exists());
        save_recent(&self.recent_files);
    }

    fn request_new(&mut self) {
        if self.modified {
            self.pending = Some(PendingAction::New);
        } else {
            self.new_document();
        }
    }

    fn new_document(&mut self) {
        self.doc = Doc::new();
        self.current_file = None;
        self.modified = false;
        self.reset_view();
        self.layers_dirty = true;
        self.dirty = true;
        self.screen = Screen::Editor;
        self.toast("Nouvelle toile créée");
    }

    fn request_open(&mut self, path: PathBuf) {
        if self.modified {
            self.pending = Some(PendingAction::Open(path));
        } else {
            self.open_path(path);
        }
    }

    fn open_dialog(&mut self) {
        let dir = Self::default_dir();
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("Toile XPen Studio", &[project::EXTENSION])
            .set_directory(dir)
            .set_title("Ouvrir une toile XPen Studio")
            .pick_file()
        {
            self.request_open(path);
        }
    }

    fn open_path(&mut self, path: PathBuf) {
        match project::load_doc(&path) {
            Ok(doc) => {
                self.doc = doc;
                self.current_file = Some(path.clone());
                self.modified = false;
                self.reset_view();
                self.layers_dirty = true;
                self.dirty = true;
                self.screen = Screen::Editor;
                self.add_recent(&path);
                let name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default();
                self.toast(format!("Toile ouverte : {}", name));
            }
            Err(e) => {
                self.toast(format!("Ouverture impossible : {}", e));
            }
        }
    }

    fn save_project(&mut self, save_as: bool) -> bool {
        let path: Option<PathBuf> = if !save_as && self.current_file.is_some() {
            self.current_file.clone()
        } else {
            let dir = Self::default_dir();
            let suggested = self
                .current_file
                .as_ref()
                .and_then(|p| p.file_name())
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "dessin.xpen".to_string());
            let picked = rfd::FileDialog::new()
                .add_filter("Toile XPen Studio", &[project::EXTENSION])
                .set_directory(dir)
                .set_file_name(suggested)
                .set_title("Enregistrer la toile")
                .save_file();
            picked.map(|mut p| {
                let is_xpen = p
                    .extension()
                    .map(|e| e.eq_ignore_ascii_case(project::EXTENSION))
                    .unwrap_or(false);
                if !is_xpen {
                    p.set_extension(project::EXTENSION);
                }
                p
            })
        };
        let Some(path) = path else {
            return false;
        };
        match project::save_doc(&self.doc, &path) {
            Ok(()) => {
                self.current_file = Some(path.clone());
                self.modified = false;
                self.add_recent(&path);
                let name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default();
                self.toast(format!("Toile enregistrée : {}", name));
                true
            }
            Err(e) => {
                self.toast(format!("Enregistrement impossible : {}", e));
                false
            }
        }
    }

    fn run_pending(&mut self) {
        match self.pending.take() {
            Some(PendingAction::Home) => self.go_home(),
            Some(PendingAction::New) => {
                self.modified = false;
                self.new_document();
            }
            Some(PendingAction::Open(p)) => {
                self.modified = false;
                self.open_path(p);
            }
            None => {}
        }
    }

    /* ---------- mises à jour ---------- */

    fn start_check(&mut self, ctx: &egui::Context) {
        if self.update_busy {
            return;
        }
        self.update_busy = true;
        self.update_state = UpdateState::Checking;
        let tx = self.update_tx.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let res = updater::check_update();
            let _ = tx.send(UpdateEvent::Checked(res));
            ctx.request_repaint();
        });
    }

    fn start_install(&mut self, ctx: &egui::Context, url: String) {
        if self.update_busy {
            return;
        }
        self.update_busy = true;
        self.update_state = UpdateState::Downloading(0, 0);
        let tx = self.update_tx.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let tx2 = tx.clone();
            let ctx2 = ctx.clone();
            let res = updater::install_update(&url, move |done, total| {
                let _ = tx2.send(UpdateEvent::Progress(done, total));
                ctx2.request_repaint();
            });
            if let Err(e) = res {
                let _ = tx.send(UpdateEvent::Failed(e));
                ctx.request_repaint();
            }
        });
    }

    fn drain_update_events(&mut self, ctx: &egui::Context) {
        let mut repaint = false;
        while let Ok(ev) = self.update_rx.try_recv() {
            repaint = true;
            match ev {
                UpdateEvent::Checked(Ok(Some(info))) => {
                    self.update_busy = false;
                    self.update_state = UpdateState::Available(info);
                }
                UpdateEvent::Checked(Ok(None)) => {
                    self.update_busy = false;
                    self.update_state = UpdateState::UpToDate(Instant::now());
                }
                UpdateEvent::Checked(Err(e)) => {
                    self.update_busy = false;
                    if self.update_manual {
                        self.update_state = UpdateState::Error(e);
                    } else {
                        self.update_state = UpdateState::Idle;
                    }
                }
                UpdateEvent::Progress(done, total) => {
                    self.update_state = UpdateState::Downloading(done, total);
                }
                UpdateEvent::Failed(e) => {
                    self.update_busy = false;
                    self.update_state = UpdateState::Error(e);
                }
            }
        }
        if !self.auto_checked && self.started.elapsed() > Duration::from_secs(4) && matches!(self.update_state, UpdateState::Idle) {
            self.auto_checked = true;
            self.update_manual = false;
            self.start_check(ctx);
        }
        let expired = matches!(&self.update_state, UpdateState::UpToDate(t) if t.elapsed() > Duration::from_secs(3));
        if expired {
            self.update_state = UpdateState::Idle;
            repaint = true;
        } else if matches!(self.update_state, UpdateState::UpToDate(_)) {
            ctx.request_repaint_after(Duration::from_millis(250));
        }
        if self.update_busy {
            ctx.request_repaint_after(Duration::from_millis(100));
        }
        if repaint {
            ctx.request_repaint();
        }
    }

    /* ---------- clavier ---------- */

    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        if self.screen != Screen::Editor || self.pending.is_some() {
            return;
        }
        let ctrl = egui::Modifiers::CTRL;
        let undo = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::Z));
        let redo1 = ctx.input_mut(|i| i.consume_key(egui::Modifiers::CTRL | egui::Modifiers::SHIFT, egui::Key::Z));
        let redo2 = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::Y));
        let save_as = ctx.input_mut(|i| i.consume_key(egui::Modifiers::CTRL | egui::Modifiers::SHIFT, egui::Key::S));
        let save = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::S));
        let export = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::E));
        if undo {
            self.do_undo();
        }
        if redo1 || redo2 {
            self.do_redo();
        }
        if export {
            self.export_png();
        }
        if save_as {
            self.save_project(true);
        } else if save {
            self.save_project(false);
        }
        if save || save_as {
            return;
        }

        // Zoom clavier : Ctrl + = (ou +), Ctrl + -, Ctrl + 0
        let zoom_in = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::Equals))
            || ctx.input_mut(|i| {
                i.consume_key(egui::Modifiers::CTRL | egui::Modifiers::SHIFT, egui::Key::Equals)
            });
        let zoom_out = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::Minus));
        let zoom_reset = ctx.input_mut(|i| i.consume_key(ctrl, egui::Key::Num0));
        let anchor = self.canvas_rect.center();
        if zoom_in {
            self.apply_zoom(1.2, anchor);
        }
        if zoom_out {
            self.apply_zoom(1.0 / 1.2, anchor);
        }
        if zoom_reset {
            self.reset_view();
        }

        // Ne pas réagir aux lettres si un champ texte a le focus.
        let typing = ctx.memory(|m| m.focused().is_some());
        if typing {
            return;
        }
        let (keys, smaller, bigger) = ctx.input(|i| {
            (
                [
                    (i.key_pressed(egui::Key::P), Tool::Pen),
                    (i.key_pressed(egui::Key::C), Tool::Pencil),
                    (i.key_pressed(egui::Key::M), Tool::Marker),
                    (i.key_pressed(egui::Key::A), Tool::Airbrush),
                    (i.key_pressed(egui::Key::E), Tool::Eraser),
                    (i.key_pressed(egui::Key::I), Tool::Picker),
                ],
                i.key_pressed(egui::Key::OpenBracket),
                i.key_pressed(egui::Key::CloseBracket),
            )
        });
        for (pressed, tool) in keys {
            if pressed {
                self.set_tool(tool);
            }
        }
        let step = if self.size >= 20.0 { 4.0 } else { 1.0 };
        if smaller {
            self.size = (self.size - step).clamp(1.0, 120.0);
        }
        if bigger {
            self.size = (self.size + step).clamp(1.0, 120.0);
        }
    }

    /* ---------- entrées pointeur ---------- */

    fn handle_pointer(&mut self, ctx: &egui::Context) {
        let events = ctx.input(|i| i.events.clone());
        let space = ctx.input(|i| i.key_down(egui::Key::Space));
        let hover_pos = ctx.input(|i| i.pointer.hover_pos());
        let rect = self.canvas_rect;
        let stage = self.stage_rect;

        for ev in events {
            match ev {
                egui::Event::PointerButton {
                    pos,
                    button: egui::PointerButton::Primary,
                    pressed,
                    ..
                } => {
                    if pressed {
                        if space && stage.contains(pos) {
                            // Espace + glisser : on déplace la toile.
                            self.panning = true;
                            self.last_pan_pos = pos;
                        } else if rect.contains(pos) && self.stroke.is_none() && !self.panning {
                            if self.tool == Tool::Picker {
                                self.pick_color(pos);
                            } else {
                                self.begin_stroke(pos);
                            }
                        }
                    } else if self.panning {
                        self.panning = false;
                    } else if self.stroke.is_some() {
                        self.extend_stroke(pos, true);
                        self.end_stroke(ctx);
                    }
                }
                egui::Event::PointerMoved(pos) => {
                    if self.panning {
                        self.pan += pos - self.last_pan_pos;
                        self.last_pan_pos = pos;
                        self.canvas_rect =
                            paper_rect_for(self.base_rect, self.zoom, self.pan, self.stage_rect);
                    } else if self.stroke.is_some() {
                        self.extend_stroke(pos, false);
                    }
                }
                egui::Event::MouseWheel {
                    unit,
                    delta,
                    modifiers,
                } => {
                    if modifiers.ctrl {
                        if let Some(hpos) = hover_pos {
                            if stage.contains(hpos) {
                                let steps = match unit {
                                    egui::MouseWheelUnit::Line => delta.y,
                                    egui::MouseWheelUnit::Point => delta.y / 40.0,
                                    egui::MouseWheelUnit::Page => delta.y * 10.0,
                                };
                                if steps != 0.0 {
                                    self.apply_zoom((steps * 0.13).exp(), hpos);
                                }
                            }
                        }
                    }
                }
                _ => {}
            }
        }

        // Sécurité : bouton relâché hors fenêtre.
        if self.panning && !ctx.input(|i| i.pointer.primary_down()) {
            self.panning = false;
        }
        if self.stroke.is_some() && !ctx.input(|i| i.pointer.primary_down()) {
            if let Some(pos) = ctx.input(|i| i.pointer.latest_pos()) {
                self.extend_stroke(pos, true);
            }
            self.end_stroke(ctx);
        }
    }

    /* ---------- interface ---------- */

    fn ui_top(&mut self, ctx: &egui::Context) {
        egui::TopBottomPanel::top("top")
            .exact_height(TOP_H)
            .frame(
                egui::Frame::none()
                    .fill(col_panel())
                    .inner_margin(egui::Margin::symmetric(14.0, 9.0)),
            )
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    let logo_rect = ui.allocate_exact_size(egui::vec2(30.0, 30.0), egui::Sense::hover()).0;
                    ui.painter().rect_filled(logo_rect, Rounding::same(9.0), col_accent());
                    let lc = logo_rect.center();
                    ui.painter().circle_filled(lc + egui::vec2(0.0, -3.0), 5.0, col_white());
                    ui.painter().circle_filled(lc + egui::vec2(4.0, 5.0), 4.0, Color32::from_rgb(200, 190, 255));
                    ui.add_space(4.0);
                    ui.label(egui::RichText::new("XPen Studio").strong().size(16.0).color(col_white()));
                    ui.label(egui::RichText::new("Dessin pour tablette").size(11.0).color(col_muted()));
                    ui.add_space(8.0);
                    let zoom_pct = (self.zoom * 100.0).round() as u32;
                    let zoom_col = if (self.zoom - 1.0).abs() > 0.01 { col_white() } else { col_muted() };
                    let zoom_btn = egui::Button::new(
                        egui::RichText::new(format!("Zoom {} %", zoom_pct)).size(11.0).color(zoom_col),
                    );
                    if ui
                        .add(zoom_btn)
                        .on_hover_text(
                            "Espace + glisser : déplacer la toile\nCtrl + molette ou Ctrl + / − : zoomer\nCtrl + 0 ou clic ici : réinitialiser",
                        )
                        .clicked()
                    {
                        self.reset_view();
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        // Plein écran
                        if ui.button(if self.is_fullscreen { "Quitter le plein écran" } else { "Plein écran" }).clicked() {
                            self.is_fullscreen = !self.is_fullscreen;
                            ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(self.is_fullscreen));
                        }
                        // Exporter PNG
                        let export = egui::Button::new(egui::RichText::new("Exporter PNG").color(Color32::WHITE).strong())
                            .fill(col_accent());
                        if ui.add(export).on_hover_text("Exporter en image PNG (Ctrl+E)").clicked() {
                            self.export_png();
                        }
                        // Enregistrer la toile .xpen
                        if ui
                            .add(egui::Button::new("Enregistrer"))
                            .on_hover_text("Enregistrer la toile (Ctrl+S)\nCtrl+Maj+S : enregistrer sous")
                            .clicked()
                        {
                            self.save_project(false);
                        }
                        // Ouvrir une toile .xpen
                        if self.stroke.is_none() {
                            if ui
                                .add(egui::Button::new("Ouvrir"))
                                .on_hover_text("Ouvrir une toile .xpen")
                                .clicked()
                            {
                                self.open_dialog();
                            }
                            if ui
                                .add(egui::Button::new("Accueil"))
                                .on_hover_text("Retour à l'accueil")
                                .clicked()
                            {
                                self.request_home();
                            }
                        }
                        ui.separator();
                        // Effacer
                        if ui.add_enabled(self.stroke.is_none(), egui::Button::new("Effacer")).clicked() {
                            self.do_clear();
                        }
                        ui.separator();
                        // Rétablir / Annuler
                        if ui.add_enabled(self.doc.can_redo() && self.stroke.is_none(), egui::Button::new("Rétablir")).clicked() {
                            self.do_redo();
                        }
                        if ui.add_enabled(self.doc.can_undo() && self.stroke.is_none(), egui::Button::new("Annuler")).clicked() {
                            self.do_undo();
                        }
                        ui.separator();
                        // Mises à jour
                        self.ui_update_button(ctx, ui);
                    });
                });
            });
    }

    fn ui_update_button(&mut self, ctx: &egui::Context, ui: &mut egui::Ui) {
        let (label, accent, clickable) = match &self.update_state {
            UpdateState::Idle => (format!("v{}", updater::current_version()), false, true),
            UpdateState::Checking => ("Vérification…".to_string(), false, false),
            UpdateState::UpToDate(_) => ("À jour".to_string(), false, false),
            UpdateState::Available(info) => (format!("Mettre à jour {}", info.version), true, true),
            UpdateState::Downloading(done, total) => {
                if *total > 0 && *done >= *total {
                    ("Installation…".to_string(), false, false)
                } else if *total > 0 {
                    (format!("Téléchargement {} %", ((*done as f32 / *total as f32) * 100.0).round() as u32), false, false)
                } else {
                    ("Téléchargement…".to_string(), false, false)
                }
            }
            UpdateState::Error(e) => (format!("Réessayer — {}", short_err(e)), false, true),
        };

        let mut btn = egui::Button::new(egui::RichText::new(label).color(if accent { Color32::WHITE } else { col_muted() }));
        if accent {
            btn = btn.fill(col_accent());
        }
        let resp = ui.add_enabled(clickable, btn);
        let tip = match &self.update_state {
            UpdateState::Idle => "Vérifier les mises à jour".to_string(),
            UpdateState::Available(info) => format!(
                "Version {} disponible (actuelle : {}). Cliquez pour installer.",
                info.version,
                updater::current_version()
            ),
            UpdateState::Error(e) => format!("Vérification impossible : {e}"),
            _ => "Mises à jour depuis GitHub".to_string(),
        };
        let resp = resp.on_hover_text(tip);
        if resp.clicked() {
            let action = match &self.update_state {
                UpdateState::Available(info) => Some(info.url.clone()),
                UpdateState::Idle | UpdateState::Error(_) => Some(String::new()),
                _ => None,
            };
            if let Some(url) = action {
                if url.is_empty() {
                    self.update_manual = true;
                    self.start_check(ctx);
                } else {
                    self.start_install(ctx, url);
                }
            }
        }
    }

    fn ui_left(&mut self, ctx: &egui::Context) {
        egui::SidePanel::left("rail")
            .exact_width(LEFT_W)
            .resizable(false)
            .frame(
                egui::Frame::none()
                    .fill(col_panel())
                    .inner_margin(egui::Margin::symmetric(8.0, 12.0)),
            )
            .show(ctx, |ui| {
                for tool in Tool::ALL {
                    let selected = self.tool == tool;
                    let (fill, txt) = if selected {
                        (col_accent(), Color32::WHITE)
                    } else {
                        (col_widget(), col_muted())
                    };
                    let btn = egui::Button::new(egui::RichText::new(tool.label()).size(11.0).strong().color(txt)).fill(fill);
                    let resp = ui.add_sized([LEFT_W - 16.0, 40.0], btn);
                    if resp.clicked() {
                        self.set_tool(tool);
                    }
                    let key = match tool {
                        Tool::Pen => "P",
                        Tool::Pencil => "C",
                        Tool::Marker => "M",
                        Tool::Airbrush => "A",
                        Tool::Eraser => "E",
                        Tool::Picker => "I",
                    };
                    resp.on_hover_text(format!("{} ({})", tool.label(), key));
                    ui.add_space(2.0);
                }
            });
    }

    fn ui_right(&mut self, ctx: &egui::Context) {
        egui::SidePanel::right("panel")
            .exact_width(RIGHT_W)
            .resizable(false)
            .frame(
                egui::Frame::none()
                    .fill(col_panel())
                    .inner_margin(egui::Margin::symmetric(14.0, 12.0)),
            )
            .show(ctx, |ui| {
                egui::ScrollArea::vertical().show(ui, |ui| {
                    // ----- Couleur -----
                    heading(ui, "COULEUR");
                    ui.horizontal(|ui| {
                        let before = self.color;
                        ui.color_edit_button_srgb(&mut self.color);
                        if self.color != before {
                            self.hex_buf = hex_of(self.color);
                        }
                        let hex_edit = egui::TextEdit::singleline(&mut self.hex_buf)
                            .desired_width(110.0)
                            .char_limit(7)
                            .font(egui::TextStyle::Monospace);
                        let resp = ui.add(hex_edit);
                        if resp.changed() {
                            if let Some(c) = parse_hex(&self.hex_buf) {
                                self.color = c;
                            }
                        }
                        if resp.lost_focus() {
                            self.hex_buf = hex_of(self.color);
                        }
                    });
                    ui.add_space(4.0);
                    // Palette
                    ui.horizontal_wrapped(|ui| {
                        for c in PALETTE {
                            let (rect, resp) = ui.allocate_exact_size(egui::vec2(31.0, 31.0), egui::Sense::click());
                            let col = Color32::from_rgb(c[0], c[1], c[2]);
                            ui.painter().rect_filled(rect, Rounding::same(8.0), col);
                            ui.painter().rect_stroke(
                                rect,
                                Rounding::same(8.0),
                                Stroke::new(1.0, Color32::from_rgba_unmultiplied(255, 255, 255, 40)),
                            );
                            if self.color == c {
                                ui.painter().rect_stroke(rect.expand(2.5), Rounding::same(10.0), Stroke::new(2.0, col_accent()));
                            }
                            if resp.clicked() {
                                self.color = c;
                                self.hex_buf = hex_of(c);
                            }
                            resp.on_hover_text(hex_of(c));
                        }
                    });
                    ui.add_space(6.0);
                    mini_heading(ui, "RÉCENTES");
                    if self.recent.is_empty() {
                        ui.label(egui::RichText::new("Les couleurs utilisées apparaissent ici.").size(11.0).color(col_muted()));
                    } else {
                        ui.horizontal_wrapped(|ui| {
                            for c in self.recent.clone() {
                                let (rect, resp) = ui.allocate_exact_size(egui::vec2(23.0, 23.0), egui::Sense::click());
                                let col = Color32::from_rgb(c[0], c[1], c[2]);
                                ui.painter().rect_filled(rect, Rounding::same(6.0), col);
                                if self.color == c {
                                    ui.painter().rect_stroke(rect.expand(2.0), Rounding::same(8.0), Stroke::new(2.0, col_accent()));
                                }
                                if resp.clicked() {
                                    self.color = c;
                                    self.hex_buf = hex_of(c);
                                }
                            }
                        });
                    }

                    ui.add_space(12.0);
                    ui.separator();
                    ui.add_space(6.0);

                    // ----- Pinceau -----
                    heading(ui, "PINCEAU");
                    ui.add(egui::Slider::new(&mut self.size, 1.0..=120.0).text("Taille").fixed_decimals(0).suffix(" px"));
                    ui.add(egui::Slider::new(&mut self.opacity_pct, 1.0..=100.0).text("Opacité").fixed_decimals(0).suffix(" %"));
                    ui.add(egui::Slider::new(&mut self.smoothing_pct, 0.0..=100.0).text("Lissage").fixed_decimals(0).suffix(" %"));
                    ui.add_space(2.0);
                    ui.checkbox(&mut self.pressure_on, "Sensibilité à la pression");

                    // Jauge de pression
                    let (bar_rect, _) = ui.allocate_exact_size(egui::vec2(ui.available_width(), 6.0), egui::Sense::hover());
                    ui.painter().rect_filled(bar_rect, Rounding::same(3.0), col_widget());
                    let p = if self.pressure_on { self.live_pressure } else { 0.0 };
                    if p > 0.0 {
                        let mut fill = bar_rect;
                        fill.set_width(bar_rect.width() * p);
                        ui.painter().rect_filled(fill, Rounding::same(3.0), col_accent());
                    }
                    let pen_txt = if self.wintab.available {
                        "Stylet : pression Wintab active"
                    } else {
                        "Pression : Wintab absent (trace pleine)"
                    };
                    ui.label(egui::RichText::new(pen_txt).size(10.5).color(col_muted()));

                    ui.add_space(8.0);
                    ui.separator();
                    ui.add_space(6.0);

                    // ----- Calques -----
                    let mut add_clicked = false;
                    let mut del_clicked = false;
                    ui.horizontal(|ui| {
                        heading(ui, "CALQUES");
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            if ui.add_enabled(self.doc.layers.len() > 1 && self.stroke.is_none(), egui::Button::new("Suppr.")).clicked() {
                                del_clicked = true;
                            }
                            if ui.add_enabled(self.doc.layers.len() < paint::MAX_LAYERS && self.stroke.is_none(), egui::Button::new("+")).clicked() {
                                add_clicked = true;
                            }
                        });
                    });
                    if add_clicked {
                        self.doc.add_layer();
                        self.modified = true;
                        self.layers_dirty = true;
                        self.dirty = true;
                    }
                    if del_clicked {
                        self.doc.delete_active_layer();
                        self.modified = true;
                        self.layers_dirty = true;
                        self.dirty = true;
                    }

                    ui.add_space(2.0);
                    let mut new_active: Option<usize> = None;
                    let count = self.doc.layers.len();
                    egui::ScrollArea::vertical()
                        .id_source("layers-scroll")
                        .max_height(190.0)
                        .show(ui, |ui| {
                            for idx in (0..count).rev() {
                                let selected = self.doc.active == idx;
                                let lid = self.doc.layers[idx].id;
                                let tex_id = self.layer_tex.get(&lid).map(|t| t.id());
                                egui::Frame::none()
                                    .fill(if selected { Color32::from_rgb(30, 38, 62) } else { col_widget() })
                                    .rounding(Rounding::same(8.0))
                                    .inner_margin(egui::Margin::symmetric(6.0, 5.0))
                                    .show(ui, |ui| {
                                        ui.horizontal(|ui| {
                                            if ui.checkbox(&mut self.doc.layers[idx].visible, "").changed() {
                                                self.modified = true;
                                                self.dirty = true;
                                            }
                                            if let Some(tid) = tex_id {
                                                ui.add(egui::Image::new((tid, egui::vec2(48.0, 30.0))));
                                            }
                                            let name = self.doc.layers[idx].name.clone();
                                            if ui.selectable_label(selected, name).clicked() {
                                                new_active = Some(idx);
                                            }
                                        });
                                    });
                                ui.add_space(4.0);
                            }
                        });
                    if let Some(idx) = new_active {
                        if self.stroke.is_none() {
                            self.doc.active = idx;
                        }
                    }

                    ui.add_space(4.0);
                    let mut op_pct = self.doc.layers[self.doc.active].opacity * 100.0;
                    if ui.add(egui::Slider::new(&mut op_pct, 0.0..=100.0).text("Opacité du calque").fixed_decimals(0).suffix(" %")).changed() {
                        self.doc.layers[self.doc.active].opacity = op_pct / 100.0;
                        self.modified = true;
                        self.dirty = true;
                    }
                });
            });
    }

    fn update_title(&mut self, ctx: &egui::Context) {
        let desired = match self.screen {
            Screen::Home => "XPen Studio".to_string(),
            Screen::Editor => {
                let name = self
                    .current_file
                    .as_ref()
                    .and_then(|p| p.file_name())
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "Sans titre".to_string());
                if self.modified {
                    format!("XPen Studio — {} •", name)
                } else {
                    format!("XPen Studio — {}", name)
                }
            }
        };
        if desired != self.window_title {
            ctx.send_viewport_cmd(egui::ViewportCommand::Title(desired.clone()));
            self.window_title = desired;
        }
    }

    /* ---------- écran d'accueil ---------- */

    fn ui_home_top(&mut self, ctx: &egui::Context) {
        egui::TopBottomPanel::top("home-top")
            .exact_height(TOP_H)
            .frame(
                egui::Frame::none()
                    .fill(col_panel())
                    .inner_margin(egui::Margin::symmetric(14.0, 9.0)),
            )
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    let logo_rect = ui.allocate_exact_size(egui::vec2(30.0, 30.0), egui::Sense::hover()).0;
                    ui.painter().rect_filled(logo_rect, Rounding::same(9.0), col_accent());
                    let lc = logo_rect.center();
                    ui.painter().circle_filled(lc + egui::vec2(0.0, -3.0), 5.0, col_white());
                    ui.painter().circle_filled(lc + egui::vec2(4.0, 5.0), 4.0, Color32::from_rgb(200, 190, 255));
                    ui.add_space(4.0);
                    ui.label(egui::RichText::new("XPen Studio").strong().size(16.0).color(col_white()));
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        self.ui_update_button(ctx, ui);
                    });
                });
            });
    }

    fn ui_home(&mut self, ctx: &egui::Context) {
        let mut create = false;
        let mut open = false;
        let mut open_recent: Option<PathBuf> = None;
        let width = 620.0;

        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(col_bg()))
            .show(ctx, |ui| {
                egui::ScrollArea::vertical().show(ui, |ui| {
                    ui.add_space(44.0);
                    ui.vertical_centered(|ui| {
                        let (logo_rect, _) = ui.allocate_exact_size(egui::vec2(68.0, 68.0), egui::Sense::hover());
                        ui.painter().rect_filled(logo_rect, Rounding::same(20.0), col_accent());
                        let c = logo_rect.center();
                        ui.painter().circle_filled(c + egui::vec2(0.0, -8.0), 12.0, col_white());
                        ui.painter().circle_filled(c + egui::vec2(9.0, 10.0), 9.0, Color32::from_rgb(200, 190, 255));
                        ui.add_space(12.0);
                        ui.label(egui::RichText::new("XPen Studio").strong().size(30.0).color(col_white()));
                        ui.add_space(2.0);
                        ui.label(
                            egui::RichText::new("Dessin pour tablette XP-Pen · format de toile .xpen")
                                .size(12.0)
                                .color(col_muted()),
                        );
                        ui.add_space(26.0);
                        ui.horizontal(|ui| {
                            let total = 430.0;
                            ui.add_space(((ui.available_width() - total) * 0.5).max(0.0));
                            let create_btn = egui::Button::new(
                                egui::RichText::new("＋  Créer une toile").size(15.0).strong().color(Color32::WHITE),
                            )
                            .fill(col_accent())
                            .min_size(egui::vec2(210.0, 46.0));
                            if ui.add(create_btn).clicked() {
                                create = true;
                            }
                            ui.add_space(10.0);
                            let open_btn = egui::Button::new(
                                egui::RichText::new("Ouvrir une toile…").size(15.0).color(col_white()),
                            )
                            .fill(col_widget())
                            .min_size(egui::vec2(210.0, 46.0));
                            if ui.add(open_btn).clicked() {
                                open = true;
                            }
                        });
                    });
                    ui.add_space(34.0);

                    let avail_w = ui.available_width();
                    ui.horizontal(|ui| {
                        ui.add_space(((avail_w - width) * 0.5).max(0.0));
                        ui.allocate_ui_with_layout(
                            egui::vec2(width, 0.0),
                            egui::Layout::top_down(egui::Align::Min),
                            |ui| {
                                ui.label(egui::RichText::new("TOILES RÉCENTES").size(10.5).strong().color(col_muted()));
                                ui.add_space(4.0);
                                if self.recent_files.is_empty() {
                                    ui.label(
                                        egui::RichText::new("Aucune toile pour l'instant. Crée ta première toile !")
                                            .size(12.0)
                                            .color(col_muted()),
                                    );
                                }
                                for (i, path_str) in self.recent_files.clone().iter().enumerate() {
                                    let path = PathBuf::from(path_str);
                                    if !path.exists() {
                                        continue;
                                    }
                                    let name = path
                                        .file_name()
                                        .map(|n| n.to_string_lossy().to_string())
                                        .unwrap_or_default();
                                    let date = format_mtime(&path);
                                    let folder = path
                                        .parent()
                                        .map(|p| p.to_string_lossy().to_string())
                                        .unwrap_or_default();
                                    let fr = egui::Frame::none()
                                        .fill(col_widget())
                                        .rounding(Rounding::same(10.0))
                                        .inner_margin(egui::Margin::symmetric(14.0, 10.0))
                                        .show(ui, |ui| {
                                            ui.set_width(width - 28.0);
                                            ui.horizontal(|ui| {
                                                ui.label(egui::RichText::new(name).strong().size(14.0).color(col_white()));
                                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                                    ui.label(egui::RichText::new(date).size(11.0).color(col_muted()));
                                                });
                                            });
                                            ui.label(egui::RichText::new(folder).size(10.5).color(col_muted()));
                                        });
                                    let id = ui.id().with(("recent-toile", i));
                                    let resp = ui.interact(fr.response.rect, id, egui::Sense::click());
                                    if resp.hovered() {
                                        ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
                                    }
                                    if resp.clicked() {
                                        open_recent = Some(path);
                                    }
                                    ui.add_space(8.0);
                                }
                            },
                        );
                    });
                    ui.add_space(24.0);
                });
            });

        if create {
            self.request_new();
        }
        if open {
            self.open_dialog();
        }
        if let Some(p) = open_recent {
            self.request_open(p);
        }
    }

    fn ui_confirm(&mut self, ctx: &egui::Context) {
        if self.pending.is_none() {
            return;
        }
        let mut save_clicked = false;
        let mut discard_clicked = false;
        let mut cancel_clicked = false;
        egui::Window::new("Modifications non enregistrées")
            .collapsible(false)
            .resizable(false)
            .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
            .order(egui::Order::Foreground)
            .show(ctx, |ui| {
                ui.set_width(360.0);
                ui.label("Cette toile contient des modifications non enregistrées.");
                ui.add_space(8.0);
                ui.horizontal(|ui| {
                    if ui.button("Enregistrer").clicked() {
                        save_clicked = true;
                    }
                    if ui.button("Ne pas enregistrer").clicked() {
                        discard_clicked = true;
                    }
                    if ui.button("Annuler").clicked() {
                        cancel_clicked = true;
                    }
                });
            });
        if save_clicked {
            if self.save_project(false) {
                self.run_pending();
            }
        } else if discard_clicked {
            self.run_pending();
        } else if cancel_clicked {
            self.pending = None;
        }
    }

    fn ui_center(&mut self, ctx: &egui::Context) {
        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(col_bg()))
            .show(ctx, |ui| {
                let painter = ui.painter_at(ui.clip_rect());
                let rect = self.canvas_rect;
                if rect.width() <= 1.0 {
                    return;
                }
                // Ombre douce autour du papier.
                painter.rect_filled(rect.expand(10.0), Rounding::same(18.0), Color32::from_rgba_unmultiplied(0, 0, 0, 70));
                painter.rect_filled(rect.expand(4.0), Rounding::same(14.0), Color32::from_rgba_unmultiplied(0, 0, 0, 90));

                if let Some(tex) = &self.view_tex {
                    let uv = Rect::from_min_max(Pos2::new(0.0, 0.0), Pos2::new(1.0, 1.0));
                    painter.image(tex.id(), rect, uv, Color32::WHITE);
                }

                // Curseur rond à la taille du pinceau (masqué en mode déplacement).
                let hover = ctx.input(|i| i.pointer.hover_pos());
                let space = ctx.input(|i| i.key_down(egui::Key::Space));
                if space {
                    ctx.set_cursor_icon(if self.panning {
                        egui::CursorIcon::Grabbing
                    } else {
                        egui::CursorIcon::Grab
                    });
                } else if self.tool != Tool::Picker {
                    if let Some(pos) = hover {
                        if rect.contains(pos) {
                            let scale = rect.width() / DOC_W as f32;
                            let radius = (self.size * 0.5 * scale).max(3.0);
                            painter.circle_stroke(pos, radius + 1.0, Stroke::new(2.5, Color32::from_rgba_unmultiplied(0, 0, 0, 150)));
                            painter.circle_stroke(pos, radius, Stroke::new(1.5, Color32::WHITE));
                        }
                    }
                }
            });
    }

    fn ui_toast(&mut self, ctx: &egui::Context) {
        let Some((msg, when)) = &self.toast else {
            return;
        };
        if when.elapsed() > Duration::from_secs(7) {
            self.toast = None;
            return;
        }
        let msg = msg.clone();
        egui::Area::new(egui::Id::new("toast"))
            .anchor(egui::Align2::CENTER_BOTTOM, [0.0, -18.0])
            .order(egui::Order::Foreground)
            .show(ctx, |ui| {
                egui::Frame::none()
                    .fill(Color32::from_rgb(28, 34, 52))
                    .rounding(Rounding::same(10.0))
                    .inner_margin(egui::Margin::symmetric(14.0, 9.0))
                    .stroke(Stroke::new(1.0, Color32::from_rgb(52, 62, 92)))
                    .show(ui, |ui| {
                        ui.label(egui::RichText::new(msg).size(12.0).color(col_white()));
                    });
            });
        ctx.request_repaint_after(Duration::from_millis(300));
    }
}

fn config_dir() -> PathBuf {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    base.join("XPen Studio")
}

fn load_recent() -> Vec<String> {
    let path = config_dir().join("recent.json");
    let Ok(txt) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let mut list: Vec<String> = serde_json::from_str(&txt).unwrap_or_default();
    list.retain(|p| Path::new(p).exists());
    list.truncate(8);
    list
}

fn save_recent(list: &[String]) {
    let dir = config_dir();
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    if let Ok(txt) = serde_json::to_string_pretty(list) {
        let _ = fs::write(dir.join("recent.json"), txt);
    }
}

fn format_mtime(path: &Path) -> String {
    let Ok(meta) = fs::metadata(path) else {
        return String::new();
    };
    let Ok(modified) = meta.modified() else {
        return String::new();
    };
    let dt: chrono::DateTime<chrono::Local> = modified.into();
    dt.format("%d/%m/%Y %H:%M").to_string()
}

/// Rectangle affiché de la toile : base ajustée, puis zoom et déplacement,
/// avec un limitement pour qu'elle reste toujours partiellement visible.
fn paper_rect_for(base: Rect, zoom: f32, pan: Vec2, stage: Rect) -> Rect {
    let size = base.size() * zoom;
    let mut center = base.center() + pan;
    let margin = 70.0;
    let min_x = stage.left() + margin - size.x * 0.5;
    let max_x = stage.right() - margin + size.x * 0.5;
    let min_y = stage.top() + margin - size.y * 0.5;
    let max_y = stage.bottom() - margin + size.y * 0.5;
    if min_x <= max_x {
        center.x = center.x.clamp(min_x, max_x);
    }
    if min_y <= max_y {
        center.y = center.y.clamp(min_y, max_y);
    }
    Rect::from_center_size(center, size)
}

fn heading(ui: &mut egui::Ui, text: &str) {
    ui.label(egui::RichText::new(text).size(10.5).strong().color(col_muted()));
}

fn mini_heading(ui: &mut egui::Ui, text: &str) {
    ui.label(egui::RichText::new(text).size(9.5).strong().color(col_muted()));
}

fn short_err(e: &str) -> String {
    let s: String = e.chars().take(26).collect();
    if e.chars().count() > 26 {
        format!("{}…", s)
    } else {
        s
    }
}

fn save_png(path: &std::path::Path, rgba: &[u8]) -> Result<(), String> {
    let file = std::fs::File::create(path).map_err(|e| e.to_string())?;
    let mut w = std::io::BufWriter::new(file);
    {
        let mut enc = png::Encoder::new(&mut w, DOC_W as u32, DOC_H as u32);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut writer = enc.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(rgba).map_err(|e| e.to_string())?;
    }
    w.flush().map_err(|e| e.to_string())?;
    Ok(())
}

impl eframe::App for XPenApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // 1. Pression du stylet (Wintab)
        self.wintab.poll();
        if self.wintab.contact {
            self.last_contact = Instant::now();
            self.live_pressure = self.wintab.pressure;
        } else if self.last_contact.elapsed() > Duration::from_millis(250) {
            self.live_pressure = 0.0;
        }

        // 2. Mises à jour + titre de la fenêtre
        self.drain_update_events(ctx);
        self.update_title(ctx);

        // Écran d'accueil
        if self.screen == Screen::Home {
            self.ui_home_top(ctx);
            self.ui_home(ctx);
            self.ui_confirm(ctx);
            self.ui_toast(ctx);
            return;
        }

        // 3. Clavier
        self.handle_shortcuts(ctx);

        // 4. Zone du papier + pointeur
        self.canvas_rect = self.compute_canvas_rect(ctx);
        self.handle_pointer(ctx);

        // 5. Rendu de l'image
        if self.dirty {
            self.recompose(ctx);
            self.dirty = false;
        }
        if self.layers_dirty {
            self.rebuild_layer_textures(ctx);
            self.layers_dirty = false;
        }

        // 6. Interface
        self.ui_top(ctx);
        self.ui_left(ctx);
        self.ui_right(ctx);
        self.ui_center(ctx);
        self.ui_toast(ctx);
        self.ui_confirm(ctx);

        if self.stroke.is_some() {
            ctx.request_repaint();
        }
    }
}

fn main() -> Result<(), eframe::Error> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("XPen Studio")
            .with_inner_size([1440.0, 900.0])
            .with_min_inner_size([1000.0, 660.0]),
        ..Default::default()
    };
    eframe::run_native(
        "XPen Studio",
        options,
        Box::new(|cc| Ok(Box::new(XPenApp::new(cc)))),
    )
}
