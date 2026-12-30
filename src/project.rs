//! Format de fichier XPen Studio : `.xpen`
//!
//! Structure (entiers en little-endian) :
//! - magie "XPEN" (4 octets)
//! - version du format (u32) : 1
//! - largeur (u32), hauteur (u32) : 1920 x 1200
//! - calque actif (u32)
//! - nombre de calques (u32)
//! - pour chaque calque : longueur du nom (u16), nom (UTF-8), visible (u8),
//!   opacité (f32), longueur PNG (u32), PNG RGBA du calque.

use std::fs;
use std::path::Path;

use crate::paint::{Doc, Layer, DOC_H, DOC_W, MAX_LAYERS, PIXELS};

const MAGIC: &[u8; 4] = b"XPEN";
const FORMAT_VERSION: u32 = 1;

pub const EXTENSION: &str = "xpen";

fn encode_png(px: &[u8]) -> Result<Vec<u8>, String> {
    let mut buf: Vec<u8> = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut buf, DOC_W as u32, DOC_H as u32);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut w = enc.write_header().map_err(|e| e.to_string())?;
        w.write_image_data(px).map_err(|e| e.to_string())?;
    }
    Ok(buf)
}

fn decode_png(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let mut dec = png::Decoder::new(bytes);
    dec.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = dec.read_info().map_err(|e| format!("Image illisible ({e})"))?;
    let mut buf = vec![0u8; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buf).map_err(|e| format!("Image illisible ({e})"))?;
    if info.width as usize != DOC_W || info.height as usize != DOC_H {
        return Err(format!("Taille de calque non prise en charge ({} x {})", info.width, info.height));
    }
    buf.truncate(info.buffer_size());
    if buf.len() != PIXELS {
        return Err("Données de calque invalides".into());
    }
    Ok(buf)
}

pub fn save_doc(doc: &Doc, path: &Path) -> Result<(), String> {
    let mut layers_out: Vec<(String, bool, f32, Vec<u8>)> = Vec::new();
    for layer in &doc.layers {
        let png = encode_png(&layer.px)?;
        layers_out.push((layer.name.clone(), layer.visible, layer.opacity, png));
    }

    let mut out: Vec<u8> = Vec::new();
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
    out.extend_from_slice(&(DOC_W as u32).to_le_bytes());
    out.extend_from_slice(&(DOC_H as u32).to_le_bytes());
    out.extend_from_slice(&(doc.active as u32).to_le_bytes());
    out.extend_from_slice(&(layers_out.len() as u32).to_le_bytes());

    for (name, visible, opacity, png) in &layers_out {
        let mut bytes = name.as_bytes();
        if bytes.len() > 200 {
            bytes = &bytes[..200];
        }
        out.extend_from_slice(&(bytes.len() as u16).to_le_bytes());
        out.extend_from_slice(bytes);
        out.push(if *visible { 1 } else { 0 });
        out.extend_from_slice(&opacity.to_le_bytes());
        out.extend_from_slice(&(png.len() as u32).to_le_bytes());
        out.extend_from_slice(png);
    }

    // Écriture dans un fichier temporaire puis renommage (évite un fichier à moitié écrit).
    let tmp = path.with_extension("xpen.tmp");
    fs::write(&tmp, &out).map_err(|e| format!("Écriture impossible ({e})"))?;
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Enregistrement impossible ({e})")
    })
}

struct Cur<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Cur<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        if self.pos + n > self.data.len() {
            return Err("Fichier .xpen incomplet ou corrompu".into());
        }
        let s = &self.data[self.pos..self.pos + n];
        self.pos += n;
        Ok(s)
    }
    fn u8(&mut self) -> Result<u8, String> {
        Ok(self.take(1)?[0])
    }
    fn u16(&mut self) -> Result<u16, String> {
        let b = self.take(2)?;
        Ok(u16::from_le_bytes([b[0], b[1]]))
    }
    fn u32(&mut self) -> Result<u32, String> {
        let b = self.take(4)?;
        Ok(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }
    fn bytes(&mut self, n: usize) -> Result<&'a [u8], String> {
        self.take(n)
    }
}

pub fn load_doc(path: &Path) -> Result<Doc, String> {
    let data = fs::read(path).map_err(|e| format!("Lecture impossible ({e})"))?;
    let mut r = Cur { data: &data, pos: 0 };

    if r.take(4)? != MAGIC {
        return Err("Ce fichier n'est pas une toile XPen Studio (.xpen)".into());
    }
    let version = r.u32()?;
    if version == 0 || version > FORMAT_VERSION {
        return Err("Fichier créé par une version plus récente de XPen Studio".into());
    }
    let w = r.u32()?;
    let h = r.u32()?;
    if w as usize != DOC_W || h as usize != DOC_H {
        return Err(format!("Taille de toile non prise en charge ({} x {})", w, h));
    }
    let active = r.u32()? as usize;
    let count = r.u32()? as usize;
    if count == 0 || count > MAX_LAYERS {
        return Err("Nombre de calques invalide".into());
    }

    let mut layers: Vec<Layer> = Vec::with_capacity(count);
    for i in 0..count {
        let nlen = r.u16()? as usize;
        if nlen > 200 {
            return Err("Nom de calque invalide".into());
        }
        let name = String::from_utf8_lossy(r.bytes(nlen)?).to_string();
        let name = if name.trim().is_empty() {
            format!("Calque {}", i + 1)
        } else {
            name
        };
        let visible = r.u8()? != 0;
        let ob = r.take(4)?;
        let opacity = f32::from_le_bytes([ob[0], ob[1], ob[2], ob[3]]).clamp(0.0, 1.0);
        let plen = r.u32()? as usize;
        if plen == 0 || plen > PIXELS * 2 {
            return Err("Calque corrompu".into());
        }
        let px = decode_png(r.bytes(plen)?)?;
        layers.push(Layer {
            id: (i + 1) as u64,
            name,
            px,
            visible,
            opacity,
        });
    }

    let next_id = layers.len() as u64 + 1;
    Ok(Doc::from_layers(layers, active.min(count - 1), next_id))
}
