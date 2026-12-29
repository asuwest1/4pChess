/* Procedural fantasy figures: four original peoples, one per seat. Each piece is two merged, vertex-coloured
 * meshes (matte + metal) for the body and two more for a moving "arm" part. */
const Pieces = (() => {
  'use strict';
  const T = THREE, PI = Math.PI;

  // Turn order: South, West, North, East.
  const HOUSES = [
    { name: 'Emberhorn', colour: 'Red', kind: 'ember', main: 0xc3261d, dark: 0x6f1612, second: 0xf0b070, metal: 0x8d8a92, skin: 0x7a5648, sleeve: 0x5a3a22, magic: 0xff6a1a, css: '#c3261d', css2: '#f0b070' },
    { name: 'Tidecourt', colour: 'Blue', kind: 'tide', main: 0x2352bd, dark: 0x15327a, second: 0x7fe0d2, metal: 0xc9ced6, skin: 0x6fb9b4, sleeve: 0x2352bd, magic: 0x5fe3ff, css: '#2352bd', css2: '#7fe0d2' },
    { name: 'Sunhive', colour: 'Gold', kind: 'hive', main: 0xefb31a, dark: 0x9a6208, second: 0xfff0b8, metal: 0xe0b24a, skin: 0x3d2a18, sleeve: 0x3d2a18, magic: 0xffc93a, css: '#efb31a', css2: '#5a3a10' },
    { name: 'Nightcap', colour: 'Black', kind: 'spore', main: 0x2f2a38, dark: 0x17141d, second: 0xe9e6ee, metal: 0x9a9dab, skin: 0xe6d8c6, sleeve: 0x2f2a38, magic: 0xa7f070, css: '#2b2830', css2: '#e9e6ee' }
  ];
  const LEATHER = 0x5a3a22, WOOD = 0x7a5230, GOLD = 0xe8b53a, DARK = 0x1c1a1f, WHITE = 0xf6f1e6;

  class Builder {
    constructor() { this.parts = {}; this.m = new T.Matrix4(); this.stack = []; this.part = 'body'; }
    push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
      this.stack.push(this.m.clone());
      this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s)));
      return this;
    }
    pop() { this.m = this.stack.pop(); return this; }
    add(geo, colour, metal, local) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (local) g.applyMatrix4(local);
      g.applyMatrix4(this.m);
      const k = this.part + (metal ? 'Metal' : 'Matte');
      (this.parts[k] = this.parts[k] || []).push([g, new T.Color(colour)]);
      return this;
    }
    at(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
      return new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
    }
    ball(x, y, z, r, c, metal, sy = 1, sz = 1, sx = 1) {
      return this.add(new T.SphereGeometry(1, 14, 10), c, metal, this.at(x, y, z, r * sx, r * sy, r * sz));
    }
    box(x, y, z, w, h, d, c, metal, rx = 0, ry = 0, rz = 0) {
      return this.add(new T.BoxGeometry(w, h, d), c, metal, this.at(x, y, z, 1, 1, 1, rx, ry, rz));
    }
    cyl(x, y, z, r1, r2, h, c, metal, seg = 16) { // r1 at the bottom, y is the base
      return this.add(new T.CylinderGeometry(r2, r1, h, seg), c, metal, this.at(x, y + h / 2, z));
    }
    limb(a, b, r1, r2, c, metal, cap = true) {
      const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), len = D.length();
      const m = new T.Matrix4().compose(A.clone().addScaledVector(D, 0.5),
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.clone().normalize()), new T.Vector3(1, 1, 1));
      this.add(new T.CylinderGeometry(r2, r1, len, 10), c, metal, m);
      if (cap) { this.ball(...a, r1, c, metal); this.ball(...b, r2, c, metal); }
      return this;
    }
    lathe(points, c, metal, seg = 28, sx = 1, sz = 1) {
      return this.add(new T.LatheGeometry(points.map(p => new T.Vector2(p[0], p[1])), seg), c, metal, this.at(0, 0, 0, sx, 1, sz));
    }
    ring(x, y, z, r, tube, c, metal, rx = PI / 2, arc = PI * 2, rz = 0, sy = 1) {
      return this.add(new T.TorusGeometry(r, tube, 8, 28, arc), c, metal, this.at(x, y, z, 1, sy, 1, rx, 0, rz));
    }
    build() {
      const out = {};
      for (const k in this.parts) {
        let n = 0;
        for (const [g] of this.parts[k]) n += g.attributes.position.count;
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
        let i = 0;
        for (const [g, c] of this.parts[k]) {
          pos.set(g.attributes.position.array, i * 3); nor.set(g.attributes.normal.array, i * 3);
          for (let j = 0, m = g.attributes.position.count; j < m; j++, i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          g.dispose();
        }
        const o = out[k] = new T.BufferGeometry();
        o.setAttribute('position', new T.BufferAttribute(pos, 3));
        o.setAttribute('normal', new T.BufferAttribute(nor, 3));
        o.setAttribute('color', new T.BufferAttribute(col, 3));
        o.computeBoundingSphere();
      }
      return out;
    }
  }

  /* ---- shared details ---- */
  function base(b, h, r = 0.36) {
    b.lathe([[0, 0], [r, 0], [r + 0.02, 0.03], [r, 0.07], [r - 0.05, 0.085], [r - 0.06, 0.12], [0, 0.12]], h.main);
    b.ring(0, 0.085, 0, r - 0.02, 0.014, GOLD, true);
  }
  const around = (n, f, from = 0, arc = PI * 2) => { for (let i = 0; i < n; i++) f(from + (i + 0.5) / n * arc, i); };
  const pair = f => { f(-1); f(1); };
  const wing = (b, x, y, z, len, wide, rz, ry, c = 0xf3e7c4) => b.push(x, y, z, 0, ry, rz).ball(0, len, 0, 1, c, false, len, 0.012, wide).pop();
  // A row of balls along a curve: tails, tentacles, coils.
  const trail = (b, n, f, c, metal) => { for (let i = 0; i < n; i++) { const [x, y, z, r] = f(i / (n - 1)); b.ball(x, y, z, r, c, metal); } };

  /* Heads. rank: 0 soldier, 1 rider, 2 caster, 3 queen, 4 king. */
  const HEAD = {
    // Emberhorn: heavy-browed ram folk with coiled horns.
    ember(b, h, y, r, rank) {
      b.ball(0, y, 0, r, h.skin, false, 1.08);
      b.limb([0, y - r * 0.1, r * 0.5], [0, y - r * 0.5, r * 1.25], r * 0.62, r * 0.42, h.skin);
      b.ball(0, y - r * 0.42, r * 1.62, r * 0.2, DARK, false, 0.7);
      pair(s => {
        b.ball(s * r * 0.5, y + r * 0.2, r * 0.82, r * 0.17, h.magic);
        b.limb([s * r * 0.15, y + r * 0.45, r * 0.85], [s * r * 0.8, y + r * 0.55, r * 0.6], r * 0.14, r * 0.12, h.skin);
        const k = r * (0.62 + rank * 0.07);
        trail(b, 13, t => { const a = 1.9 - t * 5.4, q = k * (1 - t * 0.42); return [s * (r * 0.85 + t * r * 0.75), y + r * 0.35 + Math.sin(a) * q, -r * 0.25 - Math.cos(a) * q, r * 0.32 * (1 - t * 0.72)]; }, 0xd9c7a0);
      });
      if (rank === 4) for (let i = 0; i < 3; i++) b.ball(0, y - r * (0.95 + i * 0.35), r * (1.15 - i * 0.12), r * (0.34 - i * 0.07), 0xc9b9a4);
    },
    // Tidecourt: finned sea folk with a sail crest.
    tide(b, h, y, r, rank) {
      b.ball(0, y, 0, r, h.skin, false, 1.12, 0.95);
      b.ball(0, y - r * 0.35, r * 0.62, r * 0.5, h.skin, false, 0.55);
      b.box(0, y - r * 0.38, r * 1.1, r * 0.55, r * 0.06, r * 0.05, 0x2c5f66);
      pair(s => {
        b.ball(s * r * 0.68, y + r * 0.2, r * 0.6, r * 0.33, WHITE); b.ball(s * r * 0.78, y + r * 0.2, r * 0.82, r * 0.18, DARK);
        for (let i = 0; i < 3; i++) b.limb([s * r * 0.85, y, -r * 0.1], [s * r * (1.85 - i * 0.15), y + r * (0.65 - i * 0.55), -r * 0.35], r * 0.13, r * 0.03, h.second);
      });
      for (let i = 0; i < 6; i++) { const a = 0.75 - i * 0.42; b.limb([0, y + Math.cos(a) * r, Math.sin(a) * r], [0, y + Math.cos(a) * r * (1.75 + rank * 0.1), Math.sin(a) * r * 1.6 - r * 0.25], r * 0.15, r * 0.04, i % 2 ? h.second : h.main); }
    },
    // Sunhive: beetle-shelled folk with great amber eyes.
    hive(b, h, y, r, rank) {
      b.ball(0, y, 0, r, h.skin, false, 1.05, 0.9); b.ball(0, y - r * 0.55, r * 0.45, r * 0.52, h.skin, false, 0.8);
      pair(s => {
        b.ball(s * r * 0.62, y + r * 0.15, r * 0.5, r * 0.5, 0xe2641c, true, 1.35, 0.85);
        b.limb([s * r * 0.2, y - r * 0.8, r * 0.75], [s * r * 0.08, y - r * 1.12, r * 1.0], r * 0.11, r * 0.05, h.second);
        const k = r * (1.5 + rank * 0.15);
        b.limb([s * r * 0.3, y + r * 0.8, r * 0.25], [s * r * 0.75, y + k, r * 0.55], r * 0.08, r * 0.06, h.skin);
        b.limb([s * r * 0.75, y + k, r * 0.55], [s * r * 1.05, y + k * 1.12, r * 1.15], r * 0.06, r * 0.06, h.skin); b.ball(s * r * 1.05, y + k * 1.12, r * 1.15, r * 0.16, h.main);
      });
    },
    // Nightcap: small pale faces under broad mushroom caps.
    spore(b, h, y, r, rank) {
      b.ball(0, y - r * 0.1, 0, r * 0.92, h.skin, false, 1.1);
      pair(s => { b.ball(s * r * 0.36, y - r * 0.12, r * 0.84, r * 0.17, DARK, false, 1.5); b.ball(s * r * 0.62, y - r * 0.42, r * 0.66, r * 0.16, 0xd98f8f); });
      const w = r * (1.75 + rank * 0.13), t = rank === 2 ? 2.5 : 1.25, at = y + r * 0.4;
      b.lathe([[0.001, at], [w * 0.85, at - r * 0.12], [w, at - r * 0.05]], 0xb9a7bd);
      b.lathe([[w, at - r * 0.05], [w * 0.96, at + r * 0.2], [w * 0.74, at + r * t * 0.6], [w * 0.36, at + r * t * 0.93], [0.001, at + r * t]], h.main);
      around(6, (a, i) => { const k = i % 2 ? 0.86 : 0.62, up = i % 2 ? 0.36 : 0.74; b.ball(Math.sin(a) * w * k, at + r * t * up, Math.cos(a) * w * k, r * (i % 2 ? 0.24 : 0.19), h.second, false, 0.7); });
    }
  };
  // Crowns sit above or around each head.
  function crown(b, h, y, r) {
    b.add(new T.CylinderGeometry(r * 1.08, r, r * 0.34, 20, 1, true), GOLD, true, b.at(0, y + r * 0.17, 0)); b.ring(0, y, 0, r * 1.02, r * 0.09, GOLD, true);
    around(7, (a, i) => { const x = Math.sin(a) * r * 1.05, z = Math.cos(a) * r * 1.05; b.cyl(x, y + r * 0.3, z, r * 0.2, r * 0.02, r * (i === 0 || i % 2 ? 0.7 : 0.45), GOLD, true, 5); b.ball(x, y + r * 0.2, z * 1.04, r * 0.11, h.magic, true); });
  }
  function shield(b, h) { // carried on the left arm, facing +z
    const k = h.kind;
    if (k === 'ember') { b.push(0, 0, 0, PI / 2).cyl(0, -0.02, 0, 0.145, 0.145, 0.03, h.metal, true, 8).cyl(0, 0, 0, 0.12, 0.1, 0.03, h.main, false, 8).pop(); b.push(0, 0, 0.03, PI / 2).cyl(0, 0, 0, 0.04, 0, 0.1, h.metal, true, 6).pop(); }
    if (k === 'tide') { around(7, (a, i) => b.limb([0, -0.11, 0], [Math.sin(a) * 0.17, -0.11 + Math.cos(a) * 0.25, 0.01], 0.018, 0.04, i % 2 ? h.second : h.main), -1.05, 2.1); b.ball(0, -0.11, 0.02, 0.04, GOLD, true); }
    if (k === 'hive') b.push(0, 0, 0, PI / 2).cyl(0, -0.02, 0, 0.16, 0.16, 0.03, h.second, false, 6).cyl(0, 0.005, 0, 0.13, 0.13, 0.025, h.main, false, 6).cyl(0, 0.02, 0, 0.06, 0.06, 0.03, 0xe2641c, true, 6).pop();
    if (k === 'spore') { b.ball(0, 0, 0, 0.15, h.main, false, 1, 0.35); for (const [x, y] of [[0, 0.02], [-0.08, 0.06], [0.075, -0.05], [-0.04, -0.09], [0.07, 0.08]]) b.ball(x, y, 0.045 - Math.hypot(x, y) * 0.12, 0.026, h.second, false, 1, 0.5); }
  }
  // Business end of each people's weapon, pointing up +y from the origin.
  function blade(b, h, s) {
    b.push(0, 0, 0, 0, 0, 0, s);
    if (h.kind === 'ember') { b.add(new T.ConeGeometry(0.075, 0.26, 4), h.metal, true, b.at(0, 0.13, 0, 1, 1, 0.3)); pair(q => b.limb([q * 0.03, 0.02, 0], [q * 0.11, 0.1, 0], 0.02, 0.006, h.magic)); }
    if (h.kind === 'tide') { b.box(0, 0.02, 0, 0.17, 0.025, 0.025, GOLD, true); for (const x of [-0.075, 0, 0.075]) b.cyl(x, 0.02, 0, 0.016, 0.002, x ? 0.16 : 0.22, GOLD, true, 6); }
    if (h.kind === 'hive') { b.ball(0, 0.03, 0, 0.055, h.main, false, 1.2); b.ring(0, 0.035, 0, 0.052, 0.012, h.skin); b.cyl(0, 0.07, 0, 0.032, 0, 0.2, DARK, true, 8); }
    if (h.kind === 'spore') { b.add(new T.TorusGeometry(0.1, 0.02, 6, 16, PI * 1.05), h.metal, true, b.at(-0.09, 0.03, 0, 1, 1, 0.5)); b.ball(0, 0.02, 0, 0.032, h.magic, true); }
    b.pop();
  }
  function arm(b, h, r, elbow, hand) { b.limb([0, 0, 0], elbow, r, r * 0.86, h.sleeve); b.limb(elbow, hand, r * 0.84, r * 0.7, h.skin); b.ball(...hand, r * 0.85, h.skin); }

  const MOUNT = {
    // Ember salamander: low, long, with a burning spine.
    ember(b, h) {
      const c = 0x57413a;
      b.limb([0, 0.4, -0.2], [0, 0.45, 0.16], 0.16, 0.14, c); b.limb([0, 0.48, 0.2], [0, 0.6, 0.38], 0.115, 0.1, c);
      b.ball(0, 0.63, 0.43, 0.125, c, false, 0.75, 1.3); b.ball(0, 0.57, 0.47, 0.11, h.magic, false, 0.4, 1.1);
      pair(s => {
        b.ball(s * 0.085, 0.7, 0.44, 0.035, h.magic, true); b.cyl(s * 0.07, 0.68, 0.33, 0.03, 0, 0.13, 0xd9c7a0, false, 6);
        for (const z of [0.16, -0.22]) { b.limb([s * 0.1, 0.4, z], [s * 0.26, 0.36, z + 0.04], 0.065, 0.05, c); b.limb([s * 0.26, 0.36, z + 0.04], [s * 0.25, 0.16, z + 0.05], 0.05, 0.04, c); b.ball(s * 0.25, 0.14, z + 0.08, 0.055, DARK, false, 0.5, 1.2); }
      });
      trail(b, 12, t => [Math.sin(t * 3.2) * 0.13, 0.38 - t * 0.12 + t * t * 0.3, -0.3 - Math.sin(t * 2.1) * 0.15, 0.12 * (1 - t * 0.75)], c);
      for (let i = 0; i < 5; i++) b.cyl(0, 0.54 - i * 0.012, 0.22 - i * 0.14, 0.04, 0, 0.13, i % 2 ? h.magic : 0xffa62e, false, 5);
      b.lathe([[0.2, 0.4], [0.17, 0.53], [0.08, 0.6]], h.main, false, 16, 0.95, 0.75);
      return 0.58;
    },
    // Reef steed: a giant upright seahorse.
    tide(b, h) {
      const c = 0x3f8fc9;
      trail(b, 22, t => { const a = t * 6.6; return [0, 0.19 + (1 - Math.cos(a)) * 0.075 * (1 - t * 0.45), 0.02 + Math.sin(a) * 0.12 * (1 - t * 0.55), 0.06 * (1 - t * 0.6)]; }, c);
      trail(b, 14, t => [0, 0.2 + t * 0.62, 0.02 + Math.sin(t * PI) * 0.13 - t * 0.02, 0.07 + Math.sin(t * PI * 0.92 + 0.15) * 0.1], c);
      for (let i = 0; i < 6; i++) b.ring(0, 0.3 + i * 0.08, 0.02 + Math.sin((i + 1) / 7 * PI) * 0.12, 0.1 + Math.sin((i + 1.4) / 7 * PI) * 0.062, 0.013, h.second);
      b.limb([0, 0.8, 0.02], [0, 1.02, 0.16], 0.1, 0.085, c); b.ball(0, 1.04, 0.2, 0.1, c, false, 1, 1.15); b.limb([0, 1.02, 0.27], [0, 0.96, 0.46], 0.045, 0.035, c); b.ball(0, 0.96, 0.47, 0.045, h.second, false, 1, 0.5);
      pair(s => { b.ball(s * 0.075, 1.07, 0.24, 0.036, WHITE); b.ball(s * 0.1, 1.07, 0.25, 0.02, DARK); for (let i = 0; i < 4; i++) b.limb([s * 0.1, 0.6, -0.02], [s * 0.3, 0.74 - i * 0.1, -0.12], 0.025, 0.008, h.second); });
      for (let i = 0; i < 5; i++) b.limb([0, 1.1 - i * 0.05, 0.17 - i * 0.045], [0, 1.23 - i * 0.075, 0.12 - i * 0.075], 0.024, 0.007, h.second);
      b.ball(0, 0.68, -0.09, 0.11, h.main, false, 0.45, 1.1);
      return 0.72;
    },
    // Horned beetle.
    hive(b, h) {
      const c = 0x2f2215;
      b.ball(0, 0.4, 0.2, 0.17, c, true, 0.8); b.ball(0, 0.38, 0.35, 0.1, c, true, 0.9);
      pair(s => {
        b.push(s * 0.035, 0.42, -0.1, -0.1, 0, s * 0.06).ball(0, 0, 0, 0.21, h.main, true, 0.95, 1.4, 0.92).pop();
        for (let i = 0; i < 3; i++) { const z = 0.24 - i * 0.2; b.limb([s * 0.14, 0.36, z], [s * 0.31, 0.38, z + (1 - i) * 0.06], 0.03, 0.026, c); b.limb([s * 0.31, 0.38, z + (1 - i) * 0.06], [s * 0.32, 0.13, z + (1 - i) * 0.05], 0.026, 0.014, c); }
        b.ball(s * 0.085, 0.42, 0.4, 0.034, 0xe2641c, true); b.limb([s * 0.05, 0.33, 0.42], [s * 0.02, 0.3, 0.53], 0.022, 0.008, c);
      });
      b.limb([0, 0.42, 0.4], [0, 0.57, 0.52], 0.045, 0.034, c, true); b.limb([0, 0.57, 0.52], [0, 0.78, 0.5], 0.034, 0.02, c, true);
      pair(s => b.limb([0, 0.77, 0.5], [s * 0.075, 0.87, 0.5], 0.02, 0.007, c, true));
      b.box(0, 0.6, -0.12, 0.2, 0.05, 0.3, h.second);
      return 0.64;
    },
    // Moor snail with a saddle-worn spiral shell.
    spore(b, h) {
      const c = 0xa596a8;
      b.ball(0, 0.18, 0.02, 0.13, c, false, 0.62, 2.7); b.limb([0, 0.22, 0.24], [0, 0.46, 0.38], 0.1, 0.085, c); b.ball(0, 0.49, 0.4, 0.095, c);
      pair(s => { b.limb([s * 0.04, 0.54, 0.41], [s * 0.1, 0.75, 0.47], 0.022, 0.016, c); b.ball(s * 0.1, 0.77, 0.475, 0.036, h.magic, true); b.limb([s * 0.04, 0.45, 0.47], [s * 0.08, 0.41, 0.55], 0.018, 0.01, c); });
      pair(s => trail(b, 26, t => { const a = t * 11, q = 0.17 * (1 - t * 0.85); return [s * (0.05 + t * 0.11), 0.42 + Math.sin(a) * q, -0.1 + Math.cos(a) * q, 0.1 * (1 - t * 0.68)]; }, h.main));
      pair(s => trail(b, 16, t => { const a = t * 9 + 0.3, q = 0.17 * (1 - t * 0.8); return [s * (0.128 + t * 0.075), 0.42 + Math.sin(a) * q, -0.1 + Math.cos(a) * q, 0.02 * (1 - t * 0.4)]; }, h.second));
      b.ball(0, 0.66, -0.1, 0.12, h.second, false, 0.35);
      return 0.68;
    }
  };

  const TOWER = {
    // A smouldering forge-mountain.
    ember(b, h) {
      b.lathe([[0.34, 0.12], [0.31, 0.3], [0.25, 0.55], [0.225, 0.8], [0.25, 0.95], [0.2, 1.0], [0.17, 0.9]], 0x55494a, false, 9);
      b.cyl(0, 0.86, 0, 0.19, 0.19, 0.06, h.magic, false, 16);
      around(7, (a, i) => { const s = Math.sin(a), c = Math.cos(a); b.limb([s * 0.235, 0.96, c * 0.235], [s * 0.225, 0.72 - i % 3 * 0.12, c * 0.225], 0.028, 0.018, i % 2 ? h.magic : 0xffa62e); b.cyl(s * 0.24, 0.9, c * 0.24, 0.05, 0, 0.26, 0x3c3334, false, 5); });
      around(5, a => b.push(0, 0, 0, 0, a).limb([0, 0.16, 0.33], [0, 0.42, 0.33], 0.045, 0.01, 0xd9c7a0).pop());
    },
    // A spire grown from shell and coral.
    tide(b, h) {
      for (let i = 0; i < 7; i++) { const r = 0.3 - i * 0.034; b.push(0, 0.2 + i * 0.145, 0, 0.09, i * 0.8).ball(0, 0, 0, r, i % 2 ? 0xf2ead8 : 0xe6c9b8, false, 0.62).ring(0, 0.035, 0, r * 0.95, 0.018, i % 2 ? h.main : h.second).pop(); }
      b.cyl(0, 1.12, 0, 0.1, 0, 0.26, h.main, false, 14);
      around(6, (a, i) => { const s = Math.sin(a), c = Math.cos(a), t = 0.3 + i % 3 * 0.1; b.limb([s * 0.3, 0.12, c * 0.3], [s * 0.31, t, c * 0.31], 0.03, 0.02, 0xf07a5e); b.limb([s * 0.31, t - 0.07, c * 0.31], [s * 0.26 + c * 0.08, t + 0.05, c * 0.26 - s * 0.08], 0.02, 0.013, 0xf07a5e); });
    },
    // A banded hive with a honeycomb gate.
    hive(b, h) {
      for (let i = 0; i < 7; i++) b.ring(0, 0.19 + i * 0.13, 0, [0.25, 0.265, 0.26, 0.24, 0.205, 0.155, 0.09][i], 0.085, i % 2 ? 0xc98a1a : h.main);
      b.lathe([[0.27, 0.12], [0.28, 0.4], [0.24, 0.7], [0.1, 1.02], [0, 1.05]], 0xb87712);
      around(5, a => b.push(0, 0.5, 0, 0, a).push(0, 0, 0.325, PI / 2).cyl(0, 0, 0, 0.062, 0.062, 0.03, h.second, false, 6).cyl(0, 0.012, 0, 0.042, 0.042, 0.026, 0xe2641c, true, 6).pop().pop(), 0.63);
      b.cyl(0, 1.06, 0, 0.13, 0.02, 0.2, h.second, false, 6);
    },
    // A lamplit toadstool keep.
    spore(b, h) {
      b.lathe([[0.31, 0.12], [0.24, 0.22], [0.19, 0.5], [0.2, 0.85]], h.skin); b.lathe([[0.19, 0.56], [0.29, 0.5], [0.2, 0.62]], 0xd3c4c0);
      b.lathe([[0.18, 0.84], [0.36, 0.78], [0.385, 0.82]], 0xb9a7bd); b.lathe([[0.385, 0.82], [0.37, 0.93], [0.28, 1.09], [0.13, 1.18], [0, 1.2]], h.main);
      around(7, (a, i) => b.ball(Math.sin(a) * (i % 2 ? 0.34 : 0.22), i % 2 ? 0.97 : 1.12, Math.cos(a) * (i % 2 ? 0.34 : 0.22), i % 2 ? 0.05 : 0.036, h.second, false, 0.7));
      around(3, a => b.ball(Math.sin(a) * 0.185, 0.68, Math.cos(a) * 0.185, 0.045, h.magic, true, 1.2, 0.6, 0.8), PI / 3);
      pair(s => { b.cyl(s * 0.27, 0.12, 0.13, 0.025, 0.02, 0.13, h.skin); b.ball(s * 0.27, 0.27, 0.13, 0.065, h.main, false, 0.6); });
    }
  };

  /* ---- the figures, all facing +z ---- */
  const MAKE = {
    // Foot warrior with a polearm and shield.
    1(b, h) {
      base(b, h, 0.31);
      const k = h.kind, small = k === 'spore';
      pair(s => { b.limb([s * 0.075, 0.38, 0], [s * 0.09, 0.2, 0.02], small ? 0.07 : 0.058, 0.045, h.skin); b.ball(s * 0.09, 0.15, 0.04, 0.055, k === 'ember' ? DARK : h.dark, false, 0.7, 1.4); });
      if (k === 'ember') { b.lathe([[0.18, 0.32], [0.14, 0.46], [0.17, 0.66], [0.14, 0.77], [0, 0.8]], h.main, false, 18, 1, 0.78); pair(s => b.ball(s * 0.17, 0.74, 0, 0.075, h.metal, true, 0.8)); }
      if (k === 'tide') { b.ball(0, 0.55, -0.03, 0.18, h.main, false, 1.25, 0.95); for (let i = 0; i < 4; i++) b.ball(0, 0.42 + i * 0.09, 0.075, 0.1, h.second, false, 0.42, 0.75); }
      if (k === 'hive') { for (let i = 0; i < 4; i++) b.ball(0, 0.38 + i * 0.06, -0.05 - (3 - i) * 0.02, 0.15 - Math.abs(i - 1) * 0.015, i % 2 ? h.skin : h.main, false, 0.55); b.ball(0, 0.68, 0, 0.14, h.main, false, 0.9); pair(s => wing(b, s * 0.05, 0.7, -0.12, 0.21, 0.07, -s * 0.75, s * 0.3)); }
      if (small) { b.lathe([[0.17, 0.3], [0.185, 0.42], [0.13, 0.66], [0.1, 0.78]], h.skin, false, 20); b.lathe([[0.2, 0.34], [0.165, 0.52], [0.12, 0.72]], h.main, false, 18); b.ring(0, 0.5, 0, 0.17, 0.018, h.second); }
      HEAD[k](b, h, 0.89, 0.1, 0);
      b.limb([-0.15, 0.72, 0], [-0.2, 0.6, 0.09], 0.048, 0.04, h.sleeve); b.limb([-0.2, 0.6, 0.09], [-0.13, 0.57, 0.18], 0.04, 0.034, h.skin);
      b.push(-0.14, 0.56, 0.235, 0, -0.25); shield(b, h); b.pop();
      b.part = 'arm';
      arm(b, h, 0.048, [0.06, -0.14, 0.05], [0.07, -0.1, 0.19]);
      b.limb([0.07, -0.56, 0.19], [0.07, 0.42, 0.19], 0.015, 0.015, WOOD); b.push(0.07, 0.42, 0.19); blade(b, h, 0.95); b.pop();
      return { pivot: [0.15, 0.73, 0], height: 1.2 };
    },
    // Beast rider.
    2(b, h) {
      base(b, h, 0.37);
      const y = MOUNT[h.kind](b, h), z = -0.1;
      pair(s => { b.limb([s * 0.07, y + 0.05, z], [s * 0.2, y - 0.05, z + 0.12], 0.055, 0.045, h.sleeve); b.limb([s * 0.2, y - 0.05, z + 0.12], [s * 0.21, y - 0.2, z + 0.08], 0.042, 0.034, h.skin); b.ball(s * 0.21, y - 0.22, z + 0.11, 0.038, DARK, false, 0.7, 1.6); });
      b.push(0, y, z);
      b.lathe([[0.13, -0.03], [0.1, 0.08], [0.14, 0.25], [0.11, 0.32], [0, 0.35]], h.main, false, 18, 1, 0.8); b.ring(0, 0.08, 0, 0.108, 0.018, GOLD, true, PI / 2, PI * 2, 0, 0.8); b.box(0, 0.19, 0.105, 0.07, 0.13, 0.02, h.second, false, 0.12);
      pair(s => b.ball(s * 0.145, 0.28, 0, 0.06, h.metal, true));
      b.push(0, 0, 0.02); HEAD[h.kind](b, h, 0.44, 0.09, 1); b.pop();
      b.limb([-0.15, 0.27, 0], [-0.24, 0.15, 0.06], 0.045, 0.038, h.sleeve); b.push(-0.25, 0.13, 0.13, 0, -0.7); shield(b, h); b.pop(); b.pop();
      b.part = 'arm';
      arm(b, h, 0.046, [0.08, -0.12, 0], [0.08, -0.1, 0.12]);
      b.limb([0.08, -0.22, -0.18], [0.08, 0.16, 0.66], 0.022, 0.016, WOOD); b.push(0.08, 0.16, 0.66, 1.15); blade(b, h, 0.95); b.pop();
      return { pivot: [0.15, y + 0.27, z], height: y + 0.75 };
    },
    // Spellcaster with a staff.
    3(b, h) {
      base(b, h, 0.34);
      const k = h.kind;
      b.lathe([[0.27, 0.12], [0.24, 0.22], [0.18, 0.55], [0.15, 0.8], [0.08, 0.92]], h.second, false, 26);
      const cope = new T.LatheGeometry([[0.3, 0.13], [0.27, 0.3], [0.21, 0.6], [0.19, 0.8], [0.1, 0.94]].map(p => new T.Vector2(...p)), 26, 0.5, PI * 2 - 1);
      b.add(cope, h.main); b.add(cope.clone().scale(0.96, 1, 0.96), h.dark);
      around(9, (a, i) => { const s = Math.sin(a) * 0.285, c = Math.cos(a) * 0.285; if (k === 'ember') b.cyl(s, 0.15, c, 0.035, 0, 0.14 + i % 2 * 0.06, h.magic, false, 5); else if (k === 'tide') b.ball(s, 0.17, c, 0.034, WHITE, true); else if (k === 'hive') b.push(0, 0.24, 0, 0, a).push(0, 0, 0.275, PI / 2 - 0.12).cyl(0, 0, 0, 0.042, 0.042, 0.014, h.second, false, 6).pop().pop(); else b.ball(s, 0.2 + i % 2 * 0.09, c * 0.97, 0.035, h.second); }, 0.5, PI * 2 - 1);
      b.ring(0, 0.6, 0, 0.195, 0.02, GOLD, true); b.ball(0, 0.6, 0.2, 0.034, h.magic, true); b.box(0, 0.42, 0.21, 0.06, 0.3, 0.014, h.main, false, -0.17);
      if (k === 'hive') pair(s => wing(b, s * 0.07, 0.8, -0.18, 0.26, 0.085, -s * 0.7, s * 0.3));
      if (k === 'tide') around(5, a => b.push(0, 0, 0, 0, a).limb([0, 0.88, 0.1], [0, 1.02, 0.24], 0.03, 0.008, h.second).pop(), PI / 2 + 0.3, PI - 0.6);
      b.ball(0, 0.93, 0, 0.07, h.skin); HEAD[k](b, h, 1.05, 0.11, 2);
      b.limb([-0.16, 0.82, 0.02], [-0.24, 0.71, 0.16], 0.06, 0.07, h.main); b.limb([-0.24, 0.71, 0.16], [-0.22, 0.85, 0.26], 0.05, 0.036, h.skin); b.ball(-0.22, 0.94, 0.28, 0.05, h.magic, true); b.ring(-0.22, 0.94, 0.28, 0.075, 0.007, h.magic, true, 1);
      b.part = 'arm';
      b.limb([0, 0, 0], [0.09, -0.12, 0.11], 0.06, 0.068, h.main); b.limb([0.09, -0.12, 0.11], [0.1, -0.06, 0.23], 0.05, 0.038, h.skin);
      b.limb([0.1, -0.7, 0.24], [0.1, 0.42, 0.24], 0.018, 0.016, WOOD); b.push(0.1, 0.44, 0.24);
      if (k === 'ember') { b.cyl(0, 0, 0, 0.03, 0.075, 0.07, h.metal, true, 8); b.cyl(0, 0.06, 0, 0.06, 0, 0.17, h.magic, false, 6); b.cyl(0.02, 0.06, 0.01, 0.035, 0, 0.11, 0xffd05a, false, 5); }
      if (k === 'tide') { trail(b, 14, t => [Math.sin(t * 7) * 0.075 * (1 - t * 0.5), t * 0.16, Math.cos(t * 7) * 0.075 * (1 - t * 0.5), 0.026 * (1 - t * 0.4)], 0xf07a5e); b.ball(0, 0.08, 0, 0.05, WHITE, true); }
      if (k === 'hive') { for (let i = 0; i < 4; i++) b.ball(0, 0.01 + i * 0.042, 0, i === 0 || i === 3 ? 0.045 : 0.062, 0xe2901c, true, 0.36); b.ring(0, 0.075, 0, 0.1, 0.01, GOLD, true, 0); }
      if (k === 'spore') { b.limb([0, 0, 0], [-0.03, 0.12, 0], 0.016, 0.014, WOOD); b.limb([-0.03, 0.12, 0], [-0.13, 0.13, 0], 0.014, 0.012, WOOD); b.ball(-0.13, 0.05, 0, 0.055, h.magic, true, 1.2); b.ring(-0.13, 0.11, 0, 0.035, 0.012, h.metal, true); b.ring(-0.13, -0.01, 0, 0.035, 0.012, h.metal, true); }
      b.pop();
      return { pivot: [0.17, 0.82, 0.02], height: 1.45 };
    },
    // Stronghold.
    4(b, h) {
      base(b, h, 0.38);
      TOWER[h.kind](b, h);
      b.box(0, 0.24, 0.29, 0.17, 0.24, 0.07, h.dark, false, -0.06); b.push(0, 0.35, 0.25, PI / 2).cyl(0, 0, 0, 0.085, 0.085, 0.07, h.dark, false, 18).pop();
      b.box(0, 0.23, 0.32, 0.11, 0.22, 0.03, DARK, false, -0.06); b.ball(0.03, 0.24, 0.34, 0.013, GOLD, true);
      b.part = 'arm';
      b.limb([0, -0.25, 0], [0, 0.3, 0], 0.012, 0.012, WOOD); b.ball(0, 0.31, 0, 0.026, h.magic, true);
      const f = new T.Shape(); f.moveTo(0, 0.28); f.lineTo(0.27, 0.24); f.lineTo(0.19, 0.19); f.lineTo(0.27, 0.13); f.lineTo(0, 0.11);
      b.add(new T.ExtrudeGeometry(f, { depth: 0.01, bevelEnabled: false }), h.main); b.box(0.08, 0.195, 0.005, 0.04, 0.15, 0.018, h.second);
      return { pivot: [0, 1.28, 0], height: 1.55, flag: true };
    },
    // Queen: each gown is grown rather than sewn.
    5(b, h) {
      base(b, h, 0.36);
      const k = h.kind;
      if (k === 'ember') for (let i = 0; i < 4; i++) { b.lathe([[0.31 - i * 0.05, 0.13 + i * 0.15], [0.2 - i * 0.03, 0.34 + i * 0.14], [0.1, 0.42 + i * 0.12]], i % 2 ? h.dark : h.main, false, 14); around(11, a => b.cyl(Math.sin(a + i) * (0.3 - i * 0.05), 0.13 + i * 0.15, Math.cos(a + i) * (0.3 - i * 0.05), 0.035, 0, 0.13, i % 2 ? 0xffa62e : h.magic, false, 5)); }
      if (k === 'tide') { b.lathe([[0.25, 0.42], [0.32, 0.38], [0.31, 0.48], [0.22, 0.64], [0.1, 0.76]], h.main); b.lathe([[0.15, 0.12], [0.13, 0.5]], h.dark); around(12, (a, i) => trail(b, 9, t => [Math.sin(a) * (0.27 + Math.sin(t * 6 + i) * 0.025), 0.42 - t * 0.28, Math.cos(a) * (0.27 + Math.sin(t * 6 + i) * 0.025), 0.022 * (1 - t * 0.4)], i % 2 ? h.second : 0x8fd8ea)); b.ring(0, 0.4, 0, 0.31, 0.02, h.second); }
      if (k === 'hive') { for (let i = 0; i < 7; i++) b.ring(0, 0.18 + i * 0.09, 0, [0.22, 0.225, 0.21, 0.18, 0.145, 0.105, 0.07][i], 0.075 - i * 0.003, i % 2 ? h.skin : h.main); b.cyl(0, 0.13, 0, 0.24, 0.05, 0.6, h.skin); pair(s => { wing(b, s * 0.05, 0.92, -0.12, 0.27, 0.1, -s * 0.85, s * 0.25); wing(b, s * 0.05, 0.84, -0.12, 0.2, 0.075, -s * 1.6, s * 0.25); }); }
      if (k === 'spore') { b.lathe([[0.31, 0.13], [0.24, 0.3], [0.15, 0.6], [0.1, 0.76]], h.main); for (let i = 0; i < 3; i++) { const y = 0.24 + i * 0.17, r = 0.33 - i * 0.055; b.lathe([[r * 0.72, y + 0.09], [r * 0.95, y + 0.03], [r, y - 0.02], [r * 0.9, y - 0.02]], i % 2 ? h.second : 0xcbbccd, false, 24); around(10, a => b.ball(Math.sin(a) * r, y - 0.015, Math.cos(a) * r, 0.018, h.magic, true)); } }
      b.lathe([[0.1, 0.74], [0.095, 0.8], [0.14, 0.95], [0.11, 1.03], [0.04, 1.07], [0, 1.07]], h.main, false, 24, 1, 0.85); b.ring(0, 0.79, 0, 0.1, 0.02, GOLD, true, PI / 2, PI * 2, 0, 0.9); b.ball(0, 0.94, 0.12, 0.028, h.magic, true);
      b.cyl(0, 1.04, 0, 0.042, 0.038, 0.08, h.skin); HEAD[k](b, h, 1.18, 0.098, 3); if (k === 'spore') crown(b, h, 1.32, 0.075); else crown(b, h, 1.255, 0.082);
      b.limb([-0.13, 0.98, 0], [-0.22, 0.84, 0.05], 0.042, 0.04, h.sleeve); b.limb([-0.22, 0.84, 0.05], [-0.1, 0.79, 0.16], 0.038, 0.03, h.skin);
      b.part = 'arm';
      arm(b, h, 0.042, [0.1, -0.1, 0.07], [0.13, 0.04, 0.19]);
      b.limb([0.13, -0.12, 0.17], [0.13, 0.28, 0.22], 0.013, 0.013, GOLD, true); b.ball(0.13, 0.34, 0.226, 0.055, h.magic, true); pair(s => b.limb([0.13, 0.27, 0.22], [0.13 + s * 0.08, 0.38, 0.226], 0.014, 0.006, GOLD, true));
      return { pivot: [0.13, 0.98, 0], height: 1.55 };
    },
    // Warlord-king with a two-handed weapon.
    6(b, h) {
      base(b, h, 0.38);
      const k = h.kind;
      pair(s => { b.limb([s * 0.1, 0.46, 0], [s * 0.13, 0.2, 0.04], 0.09, 0.065, h.skin); b.ball(s * 0.13, 0.15, 0.08, 0.075, DARK, false, 0.7, 1.4); });
      b.lathe([[0.24, 0.3], [0.2, 0.5], [0.17, 0.62], [0.24, 0.92], [0.18, 1.04], [0, 1.09]], h.main, false, 24, 1, 0.82);
      b.box(0, 0.42, 0.17, 0.13, 0.32, 0.02, h.second, false, -0.15); b.ring(0, 0.61, 0, 0.18, 0.03, LEATHER, false, PI / 2, PI * 2, 0, 0.84); b.push(0, 0.61, 0.165, PI / 2).cyl(0, 0, 0, 0.055, 0.055, 0.025, GOLD, true, k === 'hive' ? 6 : 14).pop();
      const cape = new T.LatheGeometry([[0.35, 0.13], [0.3, 0.45], [0.26, 0.85], [0.2, 1.05]].map(p => new T.Vector2(...p)), 20, PI * 0.55, PI * 0.9);
      if (k === 'hive') pair(s => b.push(s * 0.1, 0.62, -0.2, 0.12, 0, s * 0.12).ball(0, 0, 0, 0.17, h.main, true, 2.5, 0.45, 0.85).ball(s * 0.02, 0.1, -0.06, 0.05, h.second, false, 1.4, 0.6).pop());
      else { b.add(cape, h.dark); b.add(cape.clone().scale(0.97, 1, 0.97), h.second); }
      pair(s => { // shoulders show the people
        if (k === 'ember') { b.ball(s * 0.24, 0.98, 0, 0.11, h.metal, true, 0.8); for (let i = 0; i < 3; i++) b.limb([s * 0.24, 1.02, -0.06 + i * 0.06], [s * 0.33, 1.17, -0.08 + i * 0.08], 0.025, 0.004, h.magic); }
        if (k === 'tide') for (let i = 0; i < 5; i++) b.limb([s * 0.18, 1, 0], [s * 0.34, 1.12 - i * 0.05, -0.12 + i * 0.06], 0.03, 0.035, i % 2 ? h.second : WHITE);
        if (k === 'hive') b.push(s * 0.25, 0.99, 0, 0, 0, -s * 0.5).cyl(0, -0.03, 0, 0.115, 0.08, 0.08, h.second, false, 6).pop();
        if (k === 'spore') { b.ball(s * 0.25, 0.99, 0, 0.12, h.main, false, 0.65); for (const [x, z] of [[0.02, 0.07], [0.06, -0.03], [-0.02, -0.06]]) b.ball(s * (0.25 + x), 1.055, z, 0.024, h.second, false, 0.6); }
      });
      b.push(0, 0, 0.03); HEAD[k](b, h, 1.18, 0.115, 4); b.pop();
      if (k === 'spore') crown(b, h, 1.35, 0.1); else crown(b, h, 1.275, 0.095);
      b.limb([-0.23, 0.96, 0], [-0.31, 0.78, 0.06], 0.07, 0.062, h.sleeve); b.limb([-0.31, 0.78, 0.06], [-0.25, 0.68, 0.2], 0.06, 0.05, h.skin); b.ball(-0.25, 0.67, 0.21, 0.055, h.skin);
      b.part = 'arm';
      arm(b, h, 0.066, [0.07, -0.17, 0.06], [0.07, -0.12, 0.23]);
      b.limb([0.07, -0.42, 0.24], [0.07, 0.34, 0.24], 0.02, 0.02, WOOD); b.ball(0.07, -0.43, 0.24, 0.03, GOLD, true);
      b.push(0.07, 0.36, 0.24);
      if (k === 'ember') { pair(s => b.push(s * 0.07, 0.03, 0, 0, 0, -s * PI / 2).cyl(0, -0.05, 0, 0.065, 0.09, 0.12, h.metal, true, 8).cyl(0, 0.07, 0, 0.07, 0.07, 0.012, h.magic, false, 8).pop()); b.cyl(0, 0.08, 0, 0.035, 0, 0.1, h.metal, true, 6); }
      else if (k === 'spore') { b.lathe([[0.03, -0.02], [0.13, 0], [0.12, 0.06], [0.05, 0.13], [0, 0.14]], h.metal, true, 14); around(6, a => b.cyl(Math.sin(a) * 0.1, 0.06, Math.cos(a) * 0.1, 0.018, 0, 0.07, h.magic, true, 5)); }
      else blade(b, h, 1.5);
      b.pop();
      return { pivot: [0.22, 0.97, 0], height: 1.55 };
    }
  };

  const cache = {};
  function model(house, type) {
    const k = house * 8 + type;
    if (!cache[k]) {
      const b = new Builder(), info = MAKE[type](b, HOUSES[house]);
      cache[k] = { geo: b.build(), ...info };
    }
    return cache[k];
  }

  /* One matte and one metal material per house. When a house falls, stone spreads
   * outward from its king: uStone is the radius already petrified. */
  const materials = HOUSES.map(() => {
    const u = { uStone: { value: 0 }, uFrom: { value: new T.Vector3() } };
    const make = metal => {
      const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: metal ? 0.85 : 0, roughness: metal ? 0.32 : 0.72, side: metal ? T.FrontSide : T.DoubleSide });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uStone; uniform vec3 uFrom; float stoneK;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            stoneK = smoothstep(0., .5, uStone - distance(vW, uFrom));
            float grey = dot(diffuseColor.rgb, vec3(.3, .55, .15));
            float grain = fract(sin(dot(floor(vW * 45.), vec3(12.9, 78.2, 37.7))) * 43758.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .27, .26) + grey * .2 + grain * .06, stoneK);`)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - stoneK;')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, stoneK);');
      };
      return m;
    };
    return { matte: make(false), metal: make(true), u };
  });

  const FACING = [PI, PI / 2, 0, -PI / 2];

  function create(house, type) {
    const md = model(house, type), root = new T.Group(), body = new T.Group(), arm = new T.Group();
    const mesh = (key, parent) => {
      if (!md.geo[key]) return;
      const m = new T.Mesh(md.geo[key], materials[house][key.endsWith('Metal') ? 'metal' : 'matte']);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    };
    mesh('bodyMatte', body); mesh('bodyMetal', body); mesh('armMatte', arm); mesh('armMetal', arm);
    arm.position.set(...md.pivot);
    body.add(arm); root.add(body);
    root.rotation.y = FACING[house];
    return { root, body, arm, house, type, height: md.height, flag: !!md.flag, phase: Math.random() * 6.3 };
  }

  return { HOUSES, FACING, create, materials };
})();
