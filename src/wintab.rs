//! Lecture de la pression du stylet via Wintab (pilote XP-Pen / Wacom).
//! La DLL est chargée à la demande : si Wintab est absent, l'application
//! continue de fonctionner sans pression (souris ou stylet en mode souris).

#![cfg(target_os = "windows")]

use std::ffi::c_void;

type WtInfoW = unsafe extern "system" fn(u32, u32, *mut c_void) -> u32;
type WtOpenW = unsafe extern "system" fn(*mut c_void, *mut c_void, i32) -> *mut c_void;
type WtPacketsGet = unsafe extern "system" fn(*mut c_void, i32, *mut i32) -> i32;
type WtClose = unsafe extern "system" fn(*mut c_void) -> i32;

#[link(name = "kernel32")]
extern "system" {
    fn LoadLibraryW(name: *const u16) -> *mut c_void;
    fn GetProcAddress(module: *mut c_void, name: *const u8) -> *mut c_void;
}

#[link(name = "user32")]
extern "system" {
    fn FindWindowW(class: *const u16, title: *const u16) -> *mut c_void;
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

// Constantes Wintab (wintab.h)
const WTI_DEFCONTEXT: u32 = 3; // contexte par défaut (tablette -> écran)
const DPK_X: u32 = 0x0001;
const DPK_Y: u32 = 0x0002;
const DPK_BUTTONS: u32 = 0x0008;
const DPK_NORMAL_PRESSURE: u32 = 0x0400;
// Décalages dans LOGCONTEXTW (wintab.h) : nom[40] puis champs UINT.
const OFF_PKT_DATA: usize = 96;
const OFF_PKT_MODE: usize = 100;
const OFF_MOVE_MASK: usize = 104;

pub struct Wintab {
    pub available: bool,
    pub contact: bool,
    pub pressure: f32,
    wti: Option<WtInfoW>,
    packets_get: Option<WtPacketsGet>,
    hctx: isize,
    max_pressure: f32,
    seen_max: f32,
}

impl Wintab {
    pub fn new() -> Self {
        let mut wt = Wintab {
            available: false,
            contact: false,
            pressure: 0.0,
            wti: None,
            packets_get: None,
            hctx: 0,
            max_pressure: 2048.0,
            seen_max: 0.0,
        };
        unsafe {
            let dll = LoadLibraryW(wide("wintab32.dll").as_ptr());
            if dll.is_null() {
                return wt;
            }
            let info: WtInfoW = match GetProcAddress(dll, b"WTInfoW\0".as_ptr()) {
                p if !p.is_null() => std::mem::transmute(p),
                _ => return wt,
            };
            let open: WtOpenW = match GetProcAddress(dll, b"WTOpenW\0".as_ptr()) {
                p if !p.is_null() => std::mem::transmute(p),
                _ => return wt,
            };
            let packets: WtPacketsGet = match GetProcAddress(dll, b"WTPacketsGet\0".as_ptr()) {
                p if !p.is_null() => std::mem::transmute(p),
                _ => return wt,
            };
            let _close: WtClose = match GetProcAddress(dll, b"WTClose\0".as_ptr()) {
                p if !p.is_null() => std::mem::transmute(p),
                _ => return wt,
            };

            // Contexte par défaut rempli par le pilote (mêmes coordonnées que le curseur).
            let mut ctx = vec![0u8; 512];
            if info(WTI_DEFCONTEXT, 0, ctx.as_mut_ptr() as *mut c_void) == 0 {
                return wt;
            }
            let pkt_data = DPK_X | DPK_Y | DPK_BUTTONS | DPK_NORMAL_PRESSURE;
            write_u32(&mut ctx, OFF_PKT_DATA, pkt_data);
            write_u32(&mut ctx, OFF_PKT_MODE, 0);
            write_u32(&mut ctx, OFF_MOVE_MASK, pkt_data);

            let title = wide("XPen Studio");
            let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
            if hwnd.is_null() {
                return wt;
            }

            let hctx = open(hwnd, ctx.as_mut_ptr() as *mut c_void, 1);
            if hctx.is_null() {
                return wt;
            }

            // Taille maximale de l'axe de pression (WTI_DEVICES, DVC_NPRESSURE).
            for dvc in [7u32, 0x0400] {
                let mut axis = [0i32; 4];
                if info(100, dvc, axis.as_mut_ptr() as *mut c_void) != 0 {
                    let max = axis[1];
                    if (64..=131_072).contains(&max) {
                        wt.max_pressure = max as f32;
                        break;
                    }
                }
            }

            wt.hctx = hctx as isize;
            wt.wti = Some(info);
            wt.packets_get = Some(packets);
            wt.available = true;
        }
        wt
    }

    /// Lit les paquets Wintab en attente et met à jour pression + contact.
    pub fn poll(&mut self) {
        self.contact = false;
        if !self.available {
            return;
        }
        let Some(packets_get) = self.packets_get else {
            return;
        };
        let hctx = self.hctx as *mut c_void;
        let mut buf = [0i32; 64 * 4];
        loop {
            let n = unsafe { packets_get(hctx, 64, buf.as_mut_ptr()) };
            if n <= 0 {
                break;
            }
            for i in 0..n as usize {
                let buttons = buf[i * 4 + 2] as u32;
                let raw = buf[i * 4 + 3] as u32;
                if raw as f32 > self.seen_max {
                    self.seen_max = raw as f32;
                }
                let touching = raw > 0 || (buttons & 1) != 0;
                if touching {
                    let max = self.max_pressure.max(self.seen_max).max(1.0);
                    self.pressure = (raw as f32 / max).clamp(0.0, 1.0);
                    self.contact = true;
                }
            }
            if n < 64 {
                break;
            }
        }
    }
}

fn write_u32(buf: &mut [u8], off: usize, value: u32) {
    if off + 4 <= buf.len() {
        buf[off..off + 4].copy_from_slice(&value.to_le_bytes());
    }
}
