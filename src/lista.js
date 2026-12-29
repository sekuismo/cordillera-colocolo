// Lista de números que crece sola, en un arreglo tipado: al armar mallas, las listas comunes llenaban el recolector de basura.
// Guarda en doble precisión, como una lista común; f32() es lo que va a la tarjeta.
export class Lista {
  constructor(n = 192) { this.a = new Float64Array(n); this.n = 0; }
  cabe(k) { if (this.n + k <= this.a.length) return this.a; const a = new Float64Array(Math.max(this.a.length * 2, this.n + k)); a.set(this.a); return (this.a = a); }
  push2(x, y) { const a = this.cabe(2); a[this.n++] = x; a[this.n++] = y; }
  push3(x, y, z) { const a = this.cabe(3); a[this.n++] = x; a[this.n++] = y; a[this.n++] = z; }
  suma(o) { this.cabe(o.n).set(o.a.subarray(0, o.n), this.n); this.n += o.n; }
  f32() { return new Float32Array(this.a.subarray(0, this.n)); }
}
