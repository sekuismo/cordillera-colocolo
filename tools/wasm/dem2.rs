// Lector DEM2 en WebAssembly: el mismo algoritmo que decodeDem2 de src/worker.js, que queda de respaldo.
// Se arma con tools/wasm/arma.sh → src/dem2.wasm.
#![no_std]
#![no_main]

#[panic_handler]
fn panico(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

unsafe fn u8_(p: *const u8) -> u32 { *p as u32 }
unsafe fn u16_(p: *const u8) -> u32 { (p as *const u16).read_unaligned() as u32 }
unsafe fn u32_(p: *const u8) -> u32 { (p as *const u32).read_unaligned() }

// inp: el archivo entero. q: w*h u16. lut: nctx*4096 u32. tabla: 1024 u8. filas: 3*(w+4) i32 en cero.
#[no_mangle]
pub unsafe extern "C" fn decodifica(inp: *const u8, q: *mut u16, lut: *mut u32, tabla: *mut u8, filas: *mut i32) {
    let w = u32_(inp.add(4)) as usize;
    let h = u32_(inp.add(8)) as usize;
    let nctx = u8_(inp.add(17)) as usize;
    let nsym = u8_(inp.add(18));
    let mut o = inp.add(20);
    let mut co = [0i32; 9];
    for c in co.iter_mut() {
        *c = u16_(o) as u16 as i16 as i32;
        o = o.add(2);
    }
    let mut c = 0usize;
    for s in 0..1024u32 {
        while c < nctx - 1 && s >= u16_(o.add(c * 2)) { c += 1; }
        *tabla.add(s as usize) = c as u8;
    }
    o = o.add((nctx - 1) * 2);
    for x in 0..nctx {
        let mut a = lut.add(x * 4096);
        for s in 0..nsym {
            let mut f = 0u32;
            let mut m = 0;
            loop {
                let b = *o as u32;
                o = o.add(1);
                f |= (b & 127) << m;
                m += 7;
                if b < 128 { break; }
            }
            for k in 0..f {
                *a = s | ((f - 1) << 8) | (k << 20);
                a = a.add(1);
            }
        }
    }
    let mut x = u32_(o);
    o = o.add(4);
    let mut antes2 = filas;
    let mut antes = filas.add(w + 4);
    let mut fila = filas.add(2 * (w + 4));
    let wi = w as isize;
    let mut k = 0usize;
    for j in 0..h {
        for i in 0..w {
            let pq = q.add(k);
            let at = |d: isize| *pq.offset(d) as i32;
            let p = if j >= 3 && i >= 3 && i + 3 < w {
                let base = at(-1);
                let d = |d: isize| at(d) - base;
                let s = 2048i32
                    .wrapping_add(co[0].wrapping_mul(d(-wi)))
                    .wrapping_add(co[1].wrapping_mul(d(-wi - 1)))
                    .wrapping_add(co[2].wrapping_mul(d(-wi + 1)))
                    .wrapping_add(co[3].wrapping_mul(d(-2)))
                    .wrapping_add(co[4].wrapping_mul(d(-2 * wi)))
                    .wrapping_add(co[5].wrapping_mul(d(-wi - 2)))
                    .wrapping_add(co[6].wrapping_mul(d(-wi + 2)))
                    .wrapping_add(co[7].wrapping_mul(d(-2 * wi - 1)))
                    .wrapping_add(co[8].wrapping_mul(d(-2 * wi + 1)));
                base + (s >> 12)
            } else if i > 0 && j > 0 {
                at(-1) + at(-wi) - at(-wi - 1)
            } else if i > 0 {
                at(-1)
            } else if j > 0 {
                at(-wi)
            } else {
                0
            };
            let cx = 2 * (*fila.add(i + 1) + *antes.add(i + 2)) + *antes.add(i + 1) + *antes.add(i + 3) + *fila.add(i) + *antes2.add(i + 2);
            let t = *tabla.add(if cx < 1023 { cx as usize } else { 1023 }) as usize;
            let e = *lut.add((t << 12) | (x & 4095) as usize);
            x = (((e >> 8) & 4095) + 1) * (x >> 12) + (e >> 20);
            if x < 65536 {
                x = (x << 16) | u16_(o);
                o = o.add(2);
            }
            let mut z = e & 255;
            if z >= 16 {
                let nb = ((z - 16) >> 1) + 3;
                let bits = x & ((1 << nb) - 1);
                x >>= nb;
                if x < 65536 {
                    x = (x << 16) | u16_(o);
                    o = o.add(2);
                }
                z = ((2 | (z & 1)) << nb) | bits;
            }
            let r = ((z >> 1) as i32) ^ -((z & 1) as i32);
            let a = r.wrapping_abs();
            *fila.add(i + 2) = if a < 4096 { a } else { 4096 };
            *pq = (p + r) as u16;
            k += 1;
        }
        let t = antes2;
        antes2 = antes;
        antes = fila;
        fila = t;
        for i in 0..w + 4 { *fila.add(i) = 0; }
    }
}
