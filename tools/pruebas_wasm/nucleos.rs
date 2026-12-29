//! Prueba aparte (el juego no la usa): dos núcleos del juego portados a WebAssembly para medirlos contra JavaScript.
//!   1. `barre`: el barrido de sombras del relieve (src/shadow-worker.js).
//!   2. `pisa`: ¿(x, z) cae sobre una calzada? (StreetIndex.pisa, src/streets.js).
#![allow(static_mut_refs)]

static mut MONTON: Vec<Vec<u64>> = Vec::new();

/// Reserva memoria alineada a 8 bytes para que JavaScript copie ahí sus arreglos.
#[no_mangle]
pub extern "C" fn reserva(bytes: usize) -> *mut u8 {
    let mut v = vec![0u64; bytes.div_ceil(8)];
    let p = v.as_mut_ptr() as *mut u8;
    unsafe { MONTON.push(v) };
    p
}

const SOFT: f64 = 28.0;

#[no_mangle]
pub unsafe extern "C" fn barre(src: *const u16, out: *mut u8, w: i32, h: i32, step: f64, major_x: i32, dir: i32, m: f64, drop: f64) {
    let src = std::slice::from_raw_parts(src, (w * h) as usize);
    let data = std::slice::from_raw_parts_mut(out, (w * h) as usize);
    let major_x = major_x != 0;
    let (n, mm) = if major_x { (w, h) } else { (h, w) };
    let (soft, bias, span) = (SOFT / step, 2.0 / step, m * (n - 1) as f64);
    let desde = (0f64.min(-span)).floor() as i32 - 1;
    let hasta = mm as f64 + (0f64.max(-span)).ceil() + 1.0;
    let mut o = desde;
    while (o as f64) <= hasta {
        let mut hs: f64 = -1e9;
        for k in 0..n {
            let b = (o as f64 + m * k as f64 + 0.5).floor() as i32; // como Math.round
            if b < 0 || b >= mm {
                hs = -1e9;
                continue;
            }
            let a = if dir > 0 { k } else { n - 1 - k };
            let idx = (if major_x { b * w + a } else { a * w + b }) as usize;
            // Sin comprobar límites (b ya se comprobó), que es como queda más rápido.
            let (alto, data) = (*src.get_unchecked(idx) as f64, data.get_unchecked_mut(idx));
            hs -= drop;
            if alto >= hs - bias {
                *data = 255;
                if alto > hs {
                    hs = alto;
                }
            } else {
                let d = hs - bias - alto;
                *data = if d >= soft { 0 } else { (255.0 * (1.0 - d / soft)) as u8 };
            }
        }
        o += 1;
    }
}

// --- pisa: las celdas de 2 km, cada una con su subgrilla de 64 m en dos arreglos (comienzos e índices) ---
const CELL: f64 = 2048.0;
const SUB: f64 = 64.0;
const ANCHO: usize = 128; // celdas de 2 km por lado: sobra para la región

struct Celda {
    seg: *const f32,
    wc: *const f32,
    ini: *const u32,
    ids: *const u32,
    i0: i32,
    j0: i32,
    ni: i32,
    nj: i32,
}
static mut CELDAS: Vec<Celda> = Vec::new();
static mut TABLA: [u16; ANCHO * ANCHO] = [0; ANCHO * ANCHO]; // 0: sin celda; si no, índice + 1

#[no_mangle]
pub unsafe extern "C" fn celda(bx: usize, bz: usize, seg: *const f32, wc: *const f32, ini: *const u32, ids: *const u32, i0: i32, j0: i32, ni: i32, nj: i32) {
    CELDAS.push(Celda { seg, wc, ini, ids, i0, j0, ni, nj });
    TABLA[bz * ANCHO + bx] = CELDAS.len() as u16;
}

#[no_mangle]
pub unsafe extern "C" fn pisa(x: f64, z: f64, margen: f64) -> i32 {
    let (cx, cz) = ((x / SUB).floor() as i32, (z / SUB).floor() as i32);
    let (bz0, bz1) = (((z - 270.0) / CELL).floor() as i32, ((z + 270.0) / CELL).floor() as i32);
    let (bx0, bx1) = (((x - 270.0) / CELL).floor() as i32, ((x + 270.0) / CELL).floor() as i32);
    for bz in bz0..=bz1 {
        for bx in bx0..=bx1 {
            if bx < 0 || bz < 0 || bx >= ANCHO as i32 || bz >= ANCHO as i32 {
                continue;
            }
            let t = TABLA[bz as usize * ANCHO + bx as usize];
            if t == 0 {
                continue;
            }
            let g = &CELDAS[t as usize - 1];
            for dz in -1..=1 {
                for dx in -1..=1 {
                    let (i, j) = (cx + dx - g.i0, cz + dz - g.j0);
                    if i < 0 || j < 0 || i >= g.ni || j >= g.nj {
                        continue;
                    }
                    let q = (j * g.ni + i) as usize;
                    for p in *g.ini.add(q)..*g.ini.add(q + 1) {
                        let s = *g.ids.add(p as usize) as usize;
                        let (x0, z0) = (*g.seg.add(s * 4) as f64, *g.seg.add(s * 4 + 1) as f64);
                        let (ex, ez) = (*g.seg.add(s * 4 + 2) as f64 - x0, *g.seg.add(s * 4 + 3) as f64 - z0);
                        let mut len2 = ex * ex + ez * ez;
                        if len2 == 0.0 {
                            len2 = 1e-6;
                        }
                        let u = (((x - x0) * ex + (z - z0) * ez) / len2).min(1.0).max(0.0);
                        let (px, pz) = (x - x0 - ex * u, z - z0 - ez * u);
                        let r = *g.wc.add(s * 2) as f64 + margen;
                        if r > 0.0 && px * px + pz * pz < r * r {
                            return 1;
                        }
                    }
                }
            }
        }
    }
    0
}
